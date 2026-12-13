# 单题播放器源码

课件底部展开「许可与源码」，点击「保存播放器源码 ZIP」。无需联网。可将 ZIP 的 SHA-256 与页面展示的值比较。source.json 记录版本、模型和各文件校验值。Copyright (C) 2026 Nyxelith，原创代码采用 GNU AGPL 3.0（`AGPL-3.0-only`），条款全文见 [LICENSE](../LICENSE)。第三方代码取自 [physical-modelvis](https://github.com/zhangjszs/physical-modelvis/tree/80796391f4daee3fd52563be5b659069ea1519d9/physics-core)，保留 [MIT 原文](../vendor/physical-modelvis/LICENSE)。源码仓库：`https://github.com/Nyxessa/physics-lab-kit`

## 重建当前模型

解压源码包，用 Node.js 24、npm 和 Python 3.13 在解压根目录执行。Windows 下可在 PowerShell 中运行。输入可以是原来的单题 HTML 或该模型的场景 JSON，路径含空格时加引号。保留原文件，输出名需未被占用。

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run rebuild -- "../lesson.html" --out rebuilt.html
```

首次安装 esbuild 可能需要网络。如果 npm 已缓存当前平台、锁文件指定的依赖，可为安装命令追加 `--offline`。安装完成后，可断网重建。已有场景可用 `npm run rebuild -- "../scene.json" --out edited.html`。不要把 Agent 的 task.json 或其他模型的文件作为输入。

## 修改与验证

源文件在 src/single 下，构建入口为 scripts/rebuild-player.mjs。只读 HTML 中的场景数据块。模型计算校验通过后重新打包，修改过的播放器会带上更新后的源码。原题和变式分别生成 HTML 时，未修改的同版同模型播放器应导出相同的源码 ZIP。同一构建环境可用 `Get-FileHash ../lesson.html,./rebuilt.html` 比较原页和重建页。不同版本的压缩库可能产生不同的 ZIP 字节。

本包只含程序、锁文件、构建脚本和说明。要复现特定课堂内容，请自己保留原 HTML 或单独保存场景 JSON。分享课件会一并分享其中的场景。
