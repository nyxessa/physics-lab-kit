"""只打包本地试用所需文件，避免带入开发目录及教师场景。"""
import hashlib
import json
import subprocess
from pathlib import Path
from tempfile import TemporaryDirectory
from source_zip import archive, finish, read, source_files

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / '.artifacts'
PKG = json.loads((ROOT / 'package.json').read_text('utf-8'))
VERSION = f"{PKG['version']}-trial.{PKG['trial']}" if PKG.get('trial') else PKG['version']
NAME = 'physics-lab-kit-' + VERSION + '.zip'


def build_files(work):
    skill = 'skills/physics-lab-kit/'
    files = {
        'kit.mjs': (OUT / 'kit.mjs').read_bytes(),
        'example.json': (ROOT / 'examples/平抛落点.json').read_bytes(),
        'QUICKSTART.md': (ROOT / 'docs/TRIAL.md.in').read_text('utf-8').replace('{{VERSION}}', VERSION).encode(),
        'LICENSE': (ROOT / 'LICENSE').read_bytes(),
        'THIRD_PARTY.txt': b'physical-modelvis / physics-core / 80796391f4daee3fd52563be5b659069ea1519d9\n'
                           b'https://github.com/zhangjszs/physical-modelvis\n\n' +
                           (ROOT / 'vendor/physical-modelvis/LICENSE').read_bytes(),
    }
    for file in ['SKILL.md', 'agents/openai.yaml']:
        files[skill + file] = (ROOT / skill / file).read_bytes()

    # 由待分发的 CLI 在新目录现场生成，避免混入旧 HTML。
    for name in ['kit.mjs', 'example.json']:
        (work / name).write_bytes(files[name])
    models = json.loads(subprocess.check_output(['node', 'kit.mjs', 'models'], cwd=work))
    files['task.json'] = (json.dumps(models['teaching']['example'], ensure_ascii=False, indent=2) + '\n').encode()
    (work / 'task.json').write_bytes(files['task.json'])
    output = subprocess.check_output(
        ['node', 'kit.mjs', 'teach', 'task.json', '--out', 'preview'], cwd=work)
    if json.loads(output)['kitVersion'] != VERSION:
        raise ValueError('CLI 版本不匹配，请重新构建')
    example = json.loads(files['example.json'])
    generated = json.loads((work / 'preview/scene.json').read_bytes())
    if generated != example:
        raise ValueError('任务示例与场景示例不一致')
    files['example.html'] = (work / 'preview/lesson.html').read_bytes()
    # 综合演示与验收题使用不同数据。只提供示例课件，不携带验收答案。
    for model in models['models'][1:]:
        name = model['model']
        (work / 'demo.json').write_text(json.dumps(model['example']), encoding='utf8')
        subprocess.check_output(['node', 'kit.mjs', 'teach', 'demo.json', '--out', name], cwd=work)
        files[name+'.html'] = (work / name / 'lesson.html').read_bytes()
    for prefix, examples in [('ratio-', 'symbolExamples'), ('algebra-', 'algebraExamples')]:
        for task in models['teaching'][examples]:
            name = prefix+task['model']
            (work / 'demo.json').write_text(json.dumps(task), encoding='utf8')
            subprocess.check_output(['node', 'kit.mjs', 'teach', 'demo.json', '--out', name], cwd=work)
            files[name+'.html'] = (work / name / 'lesson.html').read_bytes()
    return files


def pack(work, files, name):
    # 固定条目时间与顺序，同一环境重打包可比较 SHA-256。
    (work / name).write_bytes(archive(files))
    digest = hashlib.sha256((work / name).read_bytes()).hexdigest()
    checksum = name + '.sha256'
    (work / checksum).write_text(f'{digest}  {name}\n', encoding='ascii', newline='\n')
    for path in (name, checksum):
        (work / path).replace(OUT / path)
    print(f'{name}  {len(files)} 个文件  SHA-256 {digest}')


def kit_source():
    inputs = json.loads((OUT / 'kit-inputs.json').read_bytes())
    files = source_files(inputs)
    for path in (
        'scripts/build-kit.mjs', 'scripts/pack_trial.py',
        'skills/physics-lab-kit/SKILL.md', 'skills/physics-lab-kit/agents/openai.yaml',
        'docs/TRIAL.md.in', 'docs/KIT-SOURCE.md', 'docs/SCENE.md', 'docs/参数验收试题.md',
        'tests/cli.test.mjs', 'tests/landing.test.mjs', 'tests/labs.test.mjs',
        'tests/single_browser.py', 'tests/clean_source.py', 'requirements-dev.txt',
        'examples/平抛落点.json',
    ):
        files[path] = read(path)
    finish(files)
    return files


def main():
    with TemporaryDirectory(dir=OUT) as tmp:
        work = Path(tmp)
        files = build_files(work)
        pack(work, files, NAME)
        files['TEST.md'] = (ROOT / 'docs/参数验收试题.md').read_bytes()
        pack(work, files, NAME.removesuffix('.zip') + '-agent-test.zip')
        pack(work, kit_source(), NAME.removesuffix('.zip') + '-source.zip')


if __name__ == '__main__':
    main()
