"""验证本次生成的完整单题源码和课件内各模型的独立源码，可在空目录离线重建。"""
import base64
import hashlib
from io import BytesIO
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'.artifacts'
PKG = json.loads((ROOT/'package.json').read_bytes())
VERSION = f"{PKG['version']}-trial.{PKG['trial']}" if PKG.get('trial') else PKG['version']
NAME = 'physics-lab-kit-'+VERSION
NPM = shutil.which('npm.cmd' if os.name=='nt' else 'npm')
# npm run 会把项目脚本设置传给子进程。模拟从解压目录直接启动命令的环境。
ENV = {k:v for k,v in os.environ.items() if not k.lower().startswith('npm_') or k.lower()=='npm_config_cache'}
ENV.update(npm_config_offline='true',npm_config_audit='false',
           npm_config_fund='false',npm_config_update_notifier='false')
ENV['PATH']=os.pathsep.join(p for p in ENV['PATH'].split(os.pathsep) if 'node_modules' not in p.lower())
for key in ['NODE_PATH','NODE_OPTIONS','ESBUILD_BINARY_PATH','PYTHONPATH']:
    ENV.pop(key,None)


def run(directory,*args,fail=False):
    result = subprocess.run(args,cwd=directory,env=ENV,stdout=subprocess.PIPE,
                            stderr=subprocess.STDOUT,encoding='utf8',errors='replace')
    if (result.returncode==0) == fail:
        raise RuntimeError(f"{args} exit={result.returncode}\n{result.stdout[-3000:]}")
    return result.stdout


def digest(data):
    return hashlib.sha256(data).hexdigest()


def install(blob,dest,model=None):
    with ZipFile(BytesIO(blob)) as z:
        manifest=json.loads(z.read('source.json'))
        assert manifest['version']==VERSION and manifest['model']==model
        assert len(z.namelist())==len(set(z.namelist()))
        assert set(z.namelist())==set(manifest['sha256'])|{'source.json'}
        assert z.read('LICENSE')==(ROOT/'LICENSE').read_bytes()
        for name,sha in manifest['sha256'].items():
            assert not name.startswith(('/', '.', 'node_modules/', 'data/', 'research/', 'docs/HANDOFF'))
            assert '..' not in name and '\\' not in name and ':' not in name
            raw=z.read(name)
            assert digest(raw)==sha,name
            assert not re.search(rb'\b[A-Za-z]:[\\/]|file:///[\w%]',raw),name
            if model:
                assert not name.startswith(('tests/','examples/','skills/'))
                assert name not in ('kit.mjs','src/single/cli.mjs','scene.json','task.json')
            if name.startswith(('src/','vendor/')):
                assert raw==(ROOT/name).read_bytes(),name
        z.extractall(dest)
    run(dest,NPM,'ci','--offline','--ignore-scripts','--no-audit','--no-fund')


def player_zip(page):
    data=re.search(rb'href="data:application/zip;base64,([^"]+)"',page)
    blob=base64.b64decode(data[1],validate=True)
    assert digest(blob).encode() in page
    return blob


def verify_players(root):
    with ZipFile(OUT/(NAME+'.zip')) as kit:
        by_model={}
        for name in kit.namelist():
            if not name.endswith('.html'):
                continue
            page=kit.read(name)
            blob=player_zip(page)
            with ZipFile(BytesIO(blob)) as player:
                model=json.loads(player.read('source.json'))['model']
            if model in by_model:
                assert by_model[model][0]==blob,name
            else:
                by_model[model]=(blob,page)
        assert len(by_model)==5
        original=kit.read('example.json')
        example=kit.read('example.html')

    for model,(blob,page) in by_model.items():
        folder=root/model
        install(blob,folder,model)
        lesson=folder/'单独移动的 课件.html'
        lesson.write_bytes(page)
        args=['node','scripts/rebuild-player.mjs',lesson.name,'--out','copy.html']
        run(folder,*args)
        assert (folder/'copy.html').read_bytes()==page,model
        if model=='horizontal-projectile':
            (folder/'scene.json').write_bytes(original)
            run(folder,NPM,'run','rebuild','--','scene.json','--out','json.html')
            assert (folder/'json.html').read_bytes()==example
            run(folder,*args,fail=True)
            assert (folder/'copy.html').read_bytes()==page
            bad=json.loads(original)
            bad['parameters']['g']=0
            (folder/'bad.json').write_text(json.dumps(bad),encoding='utf8')
            run(folder,'node','scripts/rebuild-player.mjs','bad.json','--out','bad.html',fail=True)
            assert not (folder/'bad.html').exists()
            # 修改源码后重新生成的包也应包含这次修改。
            css=folder/'src/single/lesson.css'
            css.write_bytes(css.read_bytes()+b'\n/* rebuild-test */\n')
            run(folder,*args[:-1],'modified.html')
            updated=player_zip((folder/'modified.html').read_bytes())
            assert updated!=blob
            with ZipFile(BytesIO(updated)) as z:
                assert z.read('src/single/lesson.css')==css.read_bytes()
        print(model, 'ZIP', len(blob), 'HTML',len(page),'字节，独立重建一致', flush=True)


def main():
    with TemporaryDirectory(prefix='单题 源码复验 ') as tmp:
        root=Path(tmp)
        cli=root/'完整工具'
        archive=OUT/(NAME+'-source.zip')
        assert digest(archive.read_bytes())==archive.with_suffix('.zip.sha256').read_text().split()[0]
        install(archive.read_bytes(),cli)
        print('完整源码已独立解压并通过 npm ci --offline，运行单题测试',flush=True)
        run(cli,NPM,'test')
        for name in ['kit.mjs',NAME+'.zip',NAME+'-agent-test.zip',NAME+'-source.zip']:
            assert (cli/'.artifacts'/name).read_bytes()==(OUT/name).read_bytes(),name
        print('单题测试通过，CLI、用户包、验收包、完整源码包重建一致',flush=True)
        verify_players(root)


if __name__=='__main__':
    main()
