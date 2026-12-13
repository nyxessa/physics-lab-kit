"""用固定构建文件和 esbuild 实际输入生成源码归档，不遍历仓库或课件目录。"""
import hashlib
import io
import json
import re
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
VENDOR = 'vendor/physical-modelvis/'
BASE = ('LICENSE', 'package-lock.json', VENDOR+'LICENSE', 'scripts/build-player.mjs',
        'scripts/rebuild-player.mjs', 'scripts/source_zip.py', 'docs/PLAYER.md')
SINGLE = set("""algebra.js assignment.js cli.mjs controls.js explanation.js fields-view.js fields.js
impact-view.js impact.js lab-player.js lab.html landing.js lesson.css lesson.html load-view.js load.js
math.js player.js ramp-view.js ramp.js render.js scene.js shared.js similarity.js source.html
teacher.js units.js velocity.js""".split())
HELPERS = {'src/arc.js','src/contact.js','src/double-ramp.js','src/events.js'}


def read(path):
    target = ROOT / path
    if target.resolve(strict=True) != target:
        raise ValueError('源码文件路径异常 '+path)
    return target.read_bytes()


def dependencies(inputs):
    files = {}
    pending = set(inputs)
    while pending:
        path = pending.pop()
        if path in files:
            continue
        vendor = re.fullmatch(r'vendor/physical-modelvis/src/(?:[a-zA-Z0-9_-]+/)+[\w-]+\.ts', path)
        if not (vendor or path in HELPERS or path in {'src/single/'+f for f in SINGLE}):
            raise ValueError('未核准的构建输入 '+path)
        files[path] = read(path)
        if vendor:
            # esbuild 会擦除类型导入，连同关联的 TS 定义一起提供给编辑器。
            for name in re.findall(r"""from\s+['"](\.[^'"]+)\.js['"]""",files[path].decode('utf8')):
                child = ((ROOT/path).parent/(name+'.ts')).resolve()
                pending.add(child.relative_to(ROOT).as_posix())
    return files


def encoded(obj):
    return (json.dumps(obj, ensure_ascii=False, indent=2)+'\n').encode()


def source_files(inputs, model=None):
    files = dependencies(inputs)
    files.update({path:read(path) for path in BASE})
    pkg = json.loads(read('package.json'))
    if model:
        pkg['scripts'] = {'rebuild':'node scripts/rebuild-player.mjs'}
    else:
        scripts = pkg['scripts']
        pkg['scripts'] = {key:scripts[key] for key in ('build:kit','pack:trial','test:kit','verify:source')}
        pkg['scripts'].update(build='npm run build:kit',test='npm run test:kit')
    files['package.json'] = encoded(pkg)
    return files


def finish(files, model=None):
    pkg = json.loads(files['package.json'])
    version = f"{pkg['version']}-trial.{pkg['trial']}" if pkg.get('trial') else pkg['version']
    name = model or 'kit'
    guide = 'docs/PLAYER.md' if model else 'docs/KIT-SOURCE.md'
    files['README.md'] = (f'# Physics Lab Kit {version} · {name}\n\n'
                          f'[安装、重建与验证]({guide})\n\n'
                          'Copyright (C) 2026 Nyxelith。原创代码采用 GNU AGPL 3.0（`AGPL-3.0-only`），'
                          '完整条款见 [LICENSE](LICENSE)。第三方计算核心保留 '
                          '[physical-modelvis MIT 声明](vendor/physical-modelvis/LICENSE)。\n\n'
                          '源码仓库：`https://github.com/Nyxessa/physics-lab-kit`\n').encode()
    files['source.json'] = encoded(dict(version=version, model=model, sha256={
        path:hashlib.sha256(data).hexdigest() for path,data in sorted(files.items())}))


def archive(files):
    buf = io.BytesIO()
    with ZipFile(buf, 'w') as z:
        for path, data in sorted(files.items()):
            z.writestr(ZipInfo(path), data, compress_type=ZIP_DEFLATED)
    return buf.getvalue()


if __name__=='__main__':
    spec = json.load(sys.stdin)
    files = source_files(spec['files'],spec['model'])
    finish(files,spec['model'])
    sys.stdout.buffer.write(archive(files))
