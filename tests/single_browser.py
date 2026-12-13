"""只用解压后的试用包生成，移走单个 HTML 后在断网 Chrome 里复验。"""
import hashlib
import json
import math
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from zipfile import ZipFile

from playwright.sync_api import expect, sync_playwright

base = Path(__file__).resolve().parents[1]
artifacts = base / '.artifacts'
pkg = json.loads((base / 'package.json').read_text('utf-8'))
version = f"{pkg['version']}-trial.{pkg['trial']}" if pkg.get('trial') else pkg['version']


def unpack_trial(work):
    path = artifacts / f'physics-lab-kit-{version}.zip'
    checksum = path.with_suffix('.zip.sha256').read_text('ascii').split()
    assert checksum == [hashlib.sha256(path.read_bytes()).hexdigest(), path.name]
    expected = ['kit.mjs', 'task.json', 'example.json', 'example.html', 'QUICKSTART.md', 'THIRD_PARTY.txt', 'LICENSE',
                'skills/physics-lab-kit/SKILL.md', 'skills/physics-lab-kit/agents/openai.yaml',
                'double-ramp.html', 'field-transfer.html', 'collision-1d.html', 'dc-load.html']
    expected += ['ratio-'+name+'.html' for name in ['double-ramp', 'field-transfer', 'horizontal-projectile', 'collision-1d', 'dc-load']]
    expected += ['algebra-'+name+'.html' for name in ['field-transfer', 'horizontal-projectile', 'collision-1d']]
    with ZipFile(path) as archive:
        assert sorted(archive.namelist()) == sorted(expected)
        for name in expected:
            text = archive.read(name).decode('utf-8')
            assert not re.search(r'\b[A-Za-z]:[\\/]|file:///|试卷库|月面平抛|电子磁谱仪|传送带|"pages":', text), name
        assert archive.read('example.json') == (base / 'examples/平抛落点.json').read_bytes()
        assert archive.read('kit.mjs') == (artifacts / 'kit.mjs').read_bytes()
        assert archive.read('THIRD_PARTY.txt').endswith((base / 'vendor/physical-modelvis/LICENSE').read_bytes())
        assert archive.read('LICENSE') == (base / 'LICENSE').read_bytes()
        for name in ['QUICKSTART.md', 'example.html']:
            assert version in archive.read(name).decode('utf-8')
        for name in expected:
            if name.startswith('skills/'):
                assert archive.read(name) == (base / name).read_bytes()
        with ZipFile(artifacts / f'physics-lab-kit-{version}-agent-test.zip') as trial:
            assert sorted(trial.namelist()) == sorted(expected + ['TEST.md'])
            assert all(name.isascii() and trial.read(name) == archive.read(name) for name in expected)
            assert trial.read('TEST.md') == (base/'docs/参数验收试题.md').read_bytes()
        archive.extractall(work)


def cli(*args, success=True):
    run = subprocess.run(['node', './kit.mjs', *args], cwd=work, capture_output=True, encoding='utf8')
    assert (run.returncode == 0) == success, (run.stdout, run.stderr)
    data = json.loads(run.stdout)
    assert data['ok'] == success
    if success:
        assert data['kitVersion'] == version
    return data


def render(name):
    data = cli('render', name+'.json', '--out', name+'.html')
    shutil.move(work / (name+'.html'), lessons)
    return data['result']


with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
    work = Path(folder) / '本地 工具'
    lessons = Path(folder) / '移动后的课件'
    work.mkdir()
    lessons.mkdir()
    unpack_trial(work)
    assert cli('teach', 'task.json', '--out', 'original')['result']['X'] == 12
    assert (work/'original/lesson.html').read_bytes() == (work/'example.html').read_bytes()
    assert cli('variant', 'original/scene.json', '--scale', 'H', '0.5', '--out', 'half')['result']['hit'] is False
    example = (work / 'example.json').read_bytes()
    assert cli('models')['models'][0]['model'] == json.loads(example)['model']
    checked = cli('validate', './example.json')['result']
    occupied = cli('render', './example.json', '--out', './example.html', success=False)
    assert occupied['error']['code'] == 'OUTPUT_EXISTS'
    assert cli('render', './example.json', '--out', './lesson.html')['result'] == checked
    assert (work / 'lesson.html').read_bytes() == (work / 'example.html').read_bytes()
    assert (work / 'example.json').read_bytes() == example
    print('试用包清单、版本、校验值及快速开始命令通过', version)
    (work / '原题.json').write_bytes(example)
    assert render('原题')['hit']
    browser = pw.chromium.launch(channel='chrome', headless=True)
    page = browser.new_page(offline=True, viewport={'width': 1280, 'height': 900})
    page.set_default_timeout(3500)
    failures = []
    page.on('pageerror', lambda e: failures.append(str(e)))
    page.on('request', lambda r: failures.append(r.url) if not r.is_navigation_request() else None)

    def load(name):
        page.goto((lessons / (name+'.html')).as_uri())
        page.wait_for_selector('#H')
        assert not failures, failures

    def text(selector):
        return page.locator(selector).inner_text()

    def download_source(model):
        page.click('#source summary')
        assert version in text('#source') and 'Copyright (c) 2026' in text('#source')
        assert 'AGPL-3.0-only' in text('#source') and 'Nyxelith' in text('#source')
        with page.expect_download() as event:
            page.click('#sourceDownload')
        assert event.value.suggested_filename == f'physics-lab-kit-{version}-{model}-source.zip'
        archive = event.value.path()
        digest = hashlib.sha256(archive.read_bytes()).hexdigest()
        assert digest in text('#source code')
        with ZipFile(archive) as z:
            meta = json.loads(z.read('source.json'))
            assert meta['version']==version and meta['model']==model
            assert set(z.namelist()) == set(meta['sha256']) | {'source.json'}
            assert z.read('vendor/physical-modelvis/LICENSE')==(base/'vendor/physical-modelvis/LICENSE').read_bytes()
            assert z.read('LICENSE')==(base/'LICENSE').read_bytes()
            for name, expected in meta['sha256'].items():
                raw = z.read(name)
                assert hashlib.sha256(raw).hexdigest()==expected
                assert 'example.invalid' not in raw.decode('utf8')
                assert name not in ('scene.json','task.json','kit.mjs','src/single/cli.mjs')
                assert not name.startswith(('docs/HANDOFF','data/','research/','examples/','tests/'))
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.click('#source summary')
        return digest

    original = (lessons / '原题.html').read_bytes()
    load('原题')
    source_hash = download_source('horizontal-projectile')
    assert [text(s) for s in ['#T', '#X', '#speeds', '#verdict']] == ['2 s', '12 m', '[5, 7] m/s', '命中目标']
    page.screenshot(path=artifacts/'landing.png', full_page=True)
    page.click('#play')
    expect(page.locator('#phase')).to_have_text('飞行中')
    page.click('#play')
    assert text('#play') == '播放' and text('#phase') == '飞行中'
    page.click('#end')
    assert text('#clock') == 't = 2 s' and 'y = 0 m' in text('#position')
    for key, speed in [('low', '5'), ('high', '7')]:
        page.click('#'+key)
        assert page.input_value('#v0') == speed and text('#verdict') == '命中目标'
    page.click('#reset')
    assert page.input_value('#v0') == '6' and text('#phase') == '抛出点'
    page.fill('#H', '0')
    assert page.is_disabled('#save') and '$.parameters.H' in text('#error')
    page.fill('#H', '10')
    assert text('#verdict') == '未到目标'
    assert '20 m' in text('#ratio') and '原来的 0.5 倍' in text('#ratio')
    with page.expect_download() as download:
        page.click('#save')
    download.value.save_as(work / '高度减半.json')
    variant = json.loads((work / '高度减半.json').read_text(encoding='utf8'))
    assert variant['sources']['H'] == 'variant' and variant['sources']['v0'] == 'given'
    result = render('高度减半')
    assert not result['hit'] and math.isclose(result['T'], math.sqrt(2)) and math.isclose(result['X'], 6*math.sqrt(2))
    load('高度减半')
    assert download_source('horizontal-projectile') == source_hash
    assert text('#X') == '8.48528 m' and text('#verdict') == '未到目标'
    assert '10 m' in text('#ratio') and '原来的 1 倍' in text('#ratio')
    assert (work / '原题.json').read_bytes() == example and (lessons / '原题.html').read_bytes() == original
    load('原题')
    assert text('#X') == '12 m'
    page.set_viewport_size({'width': 375, 'height': 812})
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=artifacts/'landing-mobile.png', full_page=True)

    # 独立新题，45 m 静落需 3 s，水平速率 8 m/s 时射程 24 m，右端不计入。
    other = json.loads(example)
    title = '"$&</script><script>window.ran=true</script><img src="https://example.invalid/">'
    other.update(title=title, parameters=dict(H=45, g=10, v0=8),
                 target=dict(a=15, b=24, includeA=True, includeB=False))
    other['sources'].update(H='given', a='diagram', b='diagram')
    (work / '另一题.json').write_text(json.dumps(other), encoding='utf8')
    result = render('另一题')
    assert (result['T'], result['X'], result['hit']) == (3, 24, False)
    load('另一题')
    assert download_source('horizontal-projectile') == source_hash
    assert page.text_content('#title') == title and page.title() == title
    assert not page.evaluate('window.ran') and not page.locator('img').count()
    assert '图读' in text('#goal') and text('#verdict') == '远端不计入'
    assert text('#speeds') == '[5, 8) m/s'
    page.fill('#H', '180')
    assert text('#T') == '6 s' and text('#X') == '48 m' and text('#speeds') == '[2.5, 4) m/s'

    del other['target'], other['sources']['a'], other['sources']['b']
    other.update(title='自由落体极限')
    other['parameters']['v0'] = 0
    (work / '无目标.json').write_text(json.dumps(other), encoding='utf8')
    assert render('无目标')['hit'] is None
    load('无目标')
    assert page.is_hidden('#zone') and page.is_hidden('#speedBox') and text('#X') == '0 m'
    page.evaluate("document.querySelector('#low').click()")
    page.evaluate("document.querySelector('#high').click()")
    page.click('#play')
    expect(page.locator('#phase')).to_have_text('首次触地', timeout=6500)
    assert text('#play') == '播放' and text('#clock') == 't = 3 s'
    task = json.loads((work/'task.json').read_text(encoding='utf8'))
    task.update(v0='5.9999999 m/s',target=dict(a='12 m',b='16 m',ends='[]'))
    (work/'near.json').write_text(json.dumps(task),encoding='utf8')
    near = cli('teach', 'near.json', '--out', 'near')
    assert near['answer'] in (work/'near/notes.txt').read_text(encoding='utf8')
    shutil.move(work/'near/lesson.html',lessons/'临界.html')
    load('临界')
    page.click('#end')
    assert text('#X') == '11.9999998 m' and text('#verdict') == '未到目标'
    assert '0.2 μm' in text('#reason') and '11.9999998' in text('#position')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.screenshot(path=artifacts/'landing-precision.png',full_page=True)
    page.click('#low')
    assert text('#X') == '12 m' and text('#verdict') == '命中目标' and '近端' in text('#reason')
    assert not failures, failures
    for spec in cli('models')['models'][1:]:
        model = spec['model']
        name = model+'.json'
        (work/name).write_text(json.dumps(spec['example']), encoding='utf8')
        result = cli('teach', name, '--out', model)
        assert cli('teach', name, '--check', model) == result
        assert result['answer'] in (work/model/'notes.txt').read_text('utf8')
        assert cli('validate', model+'/scene.json')['result'] == result['result']
        assert (work/model/'lesson.html').read_bytes() == (work/(model+'.html')).read_bytes()
        shutil.move(work/model/'lesson.html', lessons/(model+'.html'))
        page.set_viewport_size({'width': 1280, 'height': 900})
        page.goto((lessons/(model+'.html')).as_uri())
        assert text('#summary') == result['answer']
        assert download_source(model) != source_hash
        page.screenshot(path=artifacts/(model+'.png'), full_page=True)
        if model != 'dc-load':
            page.click('#play')
            assert text('#play') == '暂停'
            page.locator('#events button').last.click()
            assert text('#play') == '播放'
            assert page.locator('#events button.active').count() == 1
        def preset(index):
            page.locator('#presets button').nth(index).click()
            assert not text('#error')
        if model == 'double-ramp':
            assert '第二碰' in text('#phase') and '仅乙上过坡' in text('#summary')
            preset(2)
            assert '甲乙均上过坡' in text('#summary') and '不满足' in text('#summary')
            for i in [4, 5, 6]:
                preset(i)
                page.click('#end')
                assert '同到' in text('#phase') and '不满足' not in text('#summary')
            key, value = 'k', '3'
        if model == 'field-transfer':
            assert '离开电场' in text('#phase') and '(-3, 8)' in text('#readout')
            page.fill('#B', '0')
            assert page.is_disabled('#save')
            page.click('#reset')
            for i, status in enumerate(['击中探测屏', '与屏相切', '返回电场']):
                preset(i)
                assert status in text('#summary')
            preset(3)
            assert '纸内' in page.text_content('#plot')
            key, value = 'D', '6 m'
        if model == 'collision-1d':
            assert '碰撞后' in text('#phase')
            preset(2)
            assert '损失动能 3 J' in text('#summary')
            page.fill('#v1','-1')
            assert '不会相遇' in text('#phase') and not text('#events')
            key, value = 'kind', 'stick'
        if model == 'dc-load':
            assert page.is_hidden('#motion')
            preset(3)
            assert page.input_value('#R') == '1'
            preset(1)
            assert '最大' in text('#phase')
            page.fill('#r','0')
            assert '理想电源' in text('#phase')
            key, value = 'R', '2 Ω'
        page.click('#reset')
        assert text('#summary') == result['answer']
        page.set_viewport_size({'width': 375, 'height': 812})
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), model
        page.screenshot(path=artifacts/(model+'-mobile.png'), full_page=True)
        args = ['variant', model+'/scene.json', '--set', key, value]
        changed = cli(*args, '--out', model+'-new')
        assert changed['sources'][key] == 'variant'
        assert cli(*args, '--check', model+'-new') == changed
        assert not failures, failures
        print(model, '独立交付、离线交互、变式复验通过')
    # 使用发布包中的纯符号题，验证滑块、矢量长度、来源、复位和下载重开。
    def slide(key, value):
        loc = page.locator('#slide-'+key)
        loc.fill(str(value))
        assert not text('#error'), text('#error')
        assert math.isclose(float(page.input_value('#'+key)), value, rel_tol=1e-6)

    def arrow_length():
        return float(page.locator('.velocity').first.get_attribute('data-length') or 0)

    for task in cli('models')['teaching']['symbolExamples']:
        name = 'ratio-'+task['model']
        (work/'symbol.json').write_text(json.dumps(task), encoding='utf8')
        result = cli('teach', 'symbol.json', '--out', name)
        assert (work/name/'lesson.html').read_bytes() == (work/(name+'.html')).read_bytes()
        assert ' m/s' not in result['answer'] and ' s ' not in result['answer']
        page.set_viewport_size({'width': 1180, 'height': 940})
        page.goto((work/(name+'.html')).as_uri())
        assert '演示' in text('#heading') and not failures, failures
        assert page.locator('#inputs input[type=range]').count() == page.locator('#inputs input[type=number]').count() > 0
        if task['model']=='field-transfer':
            start_len = arrow_length()
            page.locator('#events button').nth(1).click()
            entry_len = arrow_length()
            assert math.isclose(entry_len/start_len, 1.25)
            page.locator('#events button').nth(2).click()
            assert math.isclose(arrow_length(), entry_len)
            page.click('#end')
            assert arrow_length() > entry_len
            slide('D',1)
            assert '相切' in text('#phase') and '0 v₀' in text('#meters')
            slide('D',.8)
            assert '击中' in text('#phase')
            page.click('#reset')
            page.locator('#events button').nth(1).click()
        elif task['model']=='double-ramp':
            slide('k',3)
            page.locator('#events button').nth(1).click()
            before = arrow_length()
            page.locator('#events button').nth(2).click()
            assert math.isclose(arrow_length()*2,before)
            assert '-0.5 V' in text('#meters') and '5 T' in text('#clock')
            page.locator('#events button').nth(4).click()
            assert page.locator('.velocity.zero').count()==2
            page.locator('#events button').nth(2).click()
        elif task['model']=='horizontal-projectile':
            assert 'T' == text('#T') and text('#X') == '1.2 H'
            slide('a',.6)
            slide('b',1.5)
            page.click('#low')
            assert '不计入' in text('#verdict')
            page.click('#high')
            assert '命中' in text('#verdict')
            slide('v0',1)
            assert text('#X') == '1 H' and '1 T' in text('#clock')
        elif task['model']=='collision-1d':
            slide('m2',3)
            page.locator('#events button').last.click()
            assert '-0.5 V' in text('#meters')
        else:
            slide('R',1)
            assert '最大' in text('#phase') and '50%' in text('#clock')
        page.locator('.layout').screenshot(path=artifacts/(name+'.png'))
        with page.expect_download() as saved:
            page.click('#save')
        saved.value.save_as(work/(name+'-saved.json'))
        render(name+'-saved')
        page.set_viewport_size({'width': 375, 'height': 812})
        page.goto((lessons/(name+'-saved.html')).as_uri())
        assert not text('#error') and page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not failures, failures
    print('五类无量纲示例、滑块、速度矢量、保存重开通过')
    for task in cli('models')['teaching']['algebraExamples']:
        model = task['model']
        name = 'algebra-'+model
        (work/'formula.json').write_text(json.dumps(task), encoding='utf8')
        result = cli('teach','formula.json','--out',name)
        assert result == cli('teach','formula.json','--check',name)
        assert (work/name/'lesson.html').read_bytes() == (work/(name+'.html')).read_bytes()
        assert '题设关系与联动' in (work/name/'notes.txt').read_text('utf8')
        page.set_viewport_size({'width': 1180, 'height': 940})
        page.goto((work/(name+'.html')).as_uri())
        for row in result['relations']:
            relation=page.locator('#derived-'+row['key']).locator('..')
            assert relation.locator(':scope > math').count()==1+int(bool(row['solution']))
            assert relation.locator('mo').all_text_contents().count('=')>=1
            assert 'n' not in relation.locator('mi').all_text_contents()
            assert not page.locator('#'+row['key']).count()
        assert text('label[for=var-n]') == task['variables']['n']['label']
        assert page.locator('.definition').first.locator('mfrac').count()
        assert page.evaluate("""Array.from(document.querySelectorAll('.knob input[type=range]')).every(
            s=>s.previousElementSibling.querySelector('math').getBoundingClientRect().bottom<=s.getBoundingClientRect().top)""")
        if model=='collision-1d':
            page.fill('#var-n','0')
            assert page.is_disabled('#save') and text('#error')
            slide('var-n',4)
            assert text('#derived-v2')=='-1 m/s' and text('#derived-m2')=='4 kg'
        elif model=='field-transfer':
            assert page.locator('#inputs input[type=range]').count()==5
            assert page.locator('.definition').first.locator('msubsup').count()==1
            slide('v0',2)
            page.locator('#events button').nth(1).click()
            assert text('#clock')=='t = 0.5 T' and '(2, 1.5)' in text('#readout')
            page.click('#free')
            assert page.locator('#inputs input[type=range]').count()==7 and page.is_hidden('#relations')
            assert page.input_value('#E')=='3' and page.input_value('#B')=='4'
            slide('E',1)
            slide('D',1.5)
            assert page.input_value('#B')=='4'
            with page.expect_download() as saved:
                page.click('#save')
            saved.value.save_as(work/'free.json')
            free=json.loads((work/'free.json').read_text('utf8'))
            assert free['independent'] and 'relations' not in free and 'variables' not in free
            assert free['parameters']['v0']==2 and free['parameters']['D']==1.5
            render('free')
            page.click('#linked')
            assert page.input_value('#v0')=='2' and not page.locator('#E').count()
            page.click('#reset')
            assert page.input_value('#v0')=='1'
            slide('var-n',1.5)
            assert '1.5' in text('#derived-E') and '1.75' in text('#derived-D')
        else:
            assert page.is_hidden('#limits')
            page.click('#free')
            assert page.is_visible('#limits') and page.locator('#inputs input[type=range]').count()==5
            page.click('#low')
            assert text('#verdict')=='命中目标'
            page.click('#reset')
            slide('var-n',1.5)
            assert text('#verdict')=='远端不计入'
            slide('H',10)
            assert text('#X')=='15 m'
        assert not page.is_disabled('#save')
        relations=text('#relations')
        with page.expect_download() as saved:
            page.click('#save')
        saved.value.save_as(work/(name+'-saved.json'))
        render(name+'-saved')
        page.set_viewport_size({'width': 375, 'height': 812})
        page.goto((lessons/(name+'-saved.html')).as_uri())
        assert text('#relations')==relations
        assert not text('#error') and page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        assert not failures, failures
    print('题设等式、联动、无效值恢复与另存重开通过')
    # 题面以克计量，另一个质量在解除联动后也用克，计算仍用千克。
    car={'model':'collision-1d','m1':'500 g','m2':{'expr':'n*m1'},'variables':{'n':4},
         'v1':'6 m/s','v2':{'eq':'m1*v1^2=m2*v2^2','branch':'negative'},'d':'9 m','kind':'elastic'}
    (work/'car.json').write_text(json.dumps(car),encoding='utf8')
    cli('teach','car.json','--out','car')
    page.goto((work/'car/lesson.html').as_uri())
    assert text('label[for=var-n]')=='B 与 A 的质量比'
    assert page.input_value('#m1')=='500'
    slide('m1',750)
    assert text('#derived-m2')=='3 kg'
    page.click('#free')
    assert page.input_value('#m2')=='3000'
    slide('m2',1000)
    assert page.input_value('#m1')=='750' and page.input_value('#v2')=='-3'
    page.goto((lessons/'free.html').as_uri())
    assert not text('#error') and page.locator('#inputs input[type=range]').count()==7
    assert not page.locator('#linked').count()
    slide('m',2)
    assert page.input_value('#E')=='0.25'
    assert not failures, failures
    browser.close()
    print('单题 Chrome 离线验收通过，原题 HTML', len(original), '字节')
