# Physics Lab Kit v0.1.0

**Physics Lab Kit 是给本地 Agent 使用的高中物理仿真工具包。** 教师向本机 Agent 提供一道物理题，Agent 负责读题、选模与录入条件，工具负责单位换算、计算复核、可编辑场景生成以及可离线双击打开的交互式 HTML 课件。项目不提供云端服务、账号系统或在线托管。

支持五类固定模型：**双斜轨二次碰撞**（`double-ramp`）、**先电场后磁场**（`field-transfer`）、**一维碰撞**（`collision-1d`）、**直流电源负载**（`dc-load`）和**平抛落点**（`horizontal-projectile`），支持符号题、题给比值、题设等式联动与独立探索模式。

| 你的目标 | 从哪里开始 |
|---|---|
| 教师快速试用与提示词 | [Release 用户包](https://github.com/Nyxessa/physics-lab-kit/releases/tag/v0.1.0) 中的 `QUICKSTART.md`，或见下方[快速开始](#快速开始) |
| Agent 读题与建模规范 | [Skill 说明](skills/physics-lab-kit/SKILL.md) · [单题场景 v1](docs/SCENE.md) |
| 从源码构建与验证 | [完整工具构建说明](docs/KIT-SOURCE.md) |
| 从离线课件重建 | [单模型播放器重建说明](docs/PLAYER.md) |
| 第三方依赖与许可 | [第三方声明](THIRD_PARTY.md) · [LICENSE](LICENSE) |

## 快速开始

### 教师与本地 Agent（无需开发依赖）

1. 从 [Release 页面](https://github.com/Nyxessa/physics-lab-kit/releases/tag/v0.1.0) 下载 `physics-lab-kit-0.1.0.zip` 并解压到任意目录。双击其中的示例 `.html` 文件即可离线查看课件。
2. 若要制作新题，确保本机已安装 Node.js 24，并让支持本地读写文件与运行命令的 Agent 打开整个解压目录，按随包的 [Skill](skills/physics-lab-kit/SKILL.md) 操作。无需全局安装 Skill 或开发依赖。可直接发送以下请求：

> 请按 skills/physics-lab-kit/SKILL.md 做课件。小球从 5 m 高处以 3 m/s 水平抛向水平地面，忽略阻力，g 取 10 m/s²。目标距抛出点正下方 2 至 4 m，近端计入，远端不计入。求落点和命中速率范围。再把高度减半另存一份。

每份新课件包含上课用的 `lesson.html`、可继续改编的 `scene.json` 和备课复核用的 `notes.txt`。请教师核对讲解里的题给数值、单位和端点口径；工具无法发现 Agent 抄错的合法数值或遗漏的题意。

### 使用命令行直接生成

在仓库根目录安装开发依赖并构建后即可通过 CLI 生成课件（已在 Windows、Node.js 24、npm 11、Python 3.13 下验证）：

```powershell
npm ci --ignore-scripts --no-audit --no-fund
npm run build:kit
node .artifacts/kit.mjs models
node .artifacts/kit.mjs validate examples/平抛落点.json
node .artifacts/kit.mjs render examples/平抛落点.json --out 课堂演示.html
```

详见 [单题场景 v1](docs/SCENE.md) 与 [完整工具源码与复验](docs/KIT-SOURCE.md)。

## 离线保存与源码重建

打开任意生成或随包的单题 HTML，展开底部「许可与源码」，点击「保存播放器源码 ZIP」即可离线导出对应模型的源码包。题目数据（`scene.json`）与程序源码分开保存；分享 HTML 会一并分享其中嵌入的场景数据。

- 从单个 HTML 导出的源码 ZIP 重建该模型播放器：见 [docs/PLAYER.md](docs/PLAYER.md)。
- 从本仓库或 `-source.zip` 完整构建 CLI 与全部产物：见 [docs/KIT-SOURCE.md](docs/KIT-SOURCE.md)。

## 从源码测试与打包

```powershell
npm ci --ignore-scripts --no-audit --no-fund
python -m pip install -r requirements-dev.txt
npm test
npm run verify:source
```

| 命令 | 用途 |
|---|---|
| `npm run build:kit` | 构建 `.artifacts/kit.mjs` 命令行工具及五个内嵌播放器 |
| `npm run pack:trial` | 构建 CLI 并生成用户包、验收包、完整源码包及各自的 `.sha256` 文件 |
| `npm test` | 构建并运行单题 CLI、模型测试及离线 Chrome 交互回归 |
| `npm run verify:source` | 使用本机 npm 缓存，在独立临时目录离线重建完整工具与五个模型播放器并逐字节校验 |

## 开源许可

Copyright (C) 2026 Nyxelith

本项目原创代码采用 **GNU Affero General Public License v3.0 only**（`AGPL-3.0-only`）开源，完整条款见 [LICENSE](LICENSE)。随项目保留的第三方计算核心 `vendor/physical-modelvis` 采用 MIT License，详见 [THIRD_PARTY.md](THIRD_PARTY.md) 与 [vendor/physical-modelvis/LICENSE](vendor/physical-modelvis/LICENSE)。
