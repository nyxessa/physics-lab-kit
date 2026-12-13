# 单题工具源码与复验

源码包包含五类播放器和命令行工具。版本见 source.json 或 package.json，附带各源文件的 SHA-256。Copyright (C) 2026 Nyxelith，原创代码采用 GNU AGPL 3.0（`AGPL-3.0-only`），条款全文见 [LICENSE](../LICENSE)。[physical-modelvis 计算核心](https://github.com/zhangjszs/physical-modelvis/tree/80796391f4daee3fd52563be5b659069ea1519d9/physics-core)来自提交 80796391f4daee3fd52563be5b659069ea1519d9，保留[上游 MIT 声明](../vendor/physical-modelvis/LICENSE)。源码仓库：`https://github.com/Nyxessa/physics-lab-kit`

## 安装和构建

在解压根目录用 Windows PowerShell 执行。验证环境为 Node.js 24、npm 11、Python 3.13 和 Chrome。首次安装开发依赖可能需要网络。有完整 npm 缓存时可为 npm ci 追加 `--offline`。只用预打包工具备课无需安装这些开发依赖。

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run pack:trial
```

构建脚本 scripts/build-kit.mjs 调用 esbuild 和 Python 标准库 zipfile，生成 .artifacts/kit.mjs。scripts/pack_trial.py 在 .artifacts 生成同版本的用户 ZIP、附加 TEST.md 的验收 ZIP、完整单题源码 ZIP 及三个校验文件。同一环境重跑会替换同名构建产物。用 `Get-FileHash .artifacts/*.zip` 与原始 SHA-256 比较。不同压缩库版本或源文件换行可能改变字节。

## 生成一道平抛题

```powershell
node .artifacts/kit.mjs models
node .artifacts/kit.mjs render examples/平抛落点.json --out lesson.html
```

预期飞行 2 秒，水平射程 12 米，命中目标。见[场景格式](SCENE.md)、[本地 Agent 操作指引](../skills/physics-lab-kit/SKILL.md)。课件底部可保存[当前模型的独立播放器源码](PLAYER.md)。单个播放器的重建命令请在对应的播放器 ZIP 解压目录运行。

## 测试

```powershell
python -m pip install -r requirements-dev.txt
npm test
npm run verify:source
```

npm test 重建并检验该包内的单题命令、物理模型和断网 Chrome 交互。使用本机 Chrome，无需下载 Playwright 自带浏览器。verify:source 单独解压三个层次的文件，在临时目录重建完整工具和五个独立播放器，并复验输出。该命令强制 npm 离线安装，须已有当前系统的 npm 依赖缓存。上述测试无须试卷库或其他工作目录。
