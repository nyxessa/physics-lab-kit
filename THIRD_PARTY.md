# 第三方来源与许可声明

## 项目主体许可

Copyright (C) 2026 Nyxelith

Physics Lab Kit 原创代码（包括 `src/`、`scripts/`、`skills/`、`tests/`、`docs/` 与 `examples/` 中的原创示例）采用 GNU Affero General Public License v3.0 only（`AGPL-3.0-only`），完整许可证文本见根目录 [LICENSE](LICENSE)。

## 第三方物理计算核心

- **项目**：[physical-modelvis](https://github.com/zhangjszs/physical-modelvis/tree/80796391f4daee3fd52563be5b659069ea1519d9/physics-core)
- **固定提交**：`80796391f4daee3fd52563be5b659069ea1519d9`
- **许可证**：MIT License（[vendor/physical-modelvis/LICENSE](vendor/physical-modelvis/LICENSE)）
- **使用范围**：本仓库仅收录单题工具实际引用的 `physics-core/src` 子集文件（位于 `vendor/physical-modelvis/src`），覆盖 ProjectileModel、InclinedPlaneModel、CollisionModel、InelasticCollisionModel、UniformElectricModel、UniformMagneticModel 和 CircuitModel 等计算模块及关联类型定义。多阶段事件求解、边界求交、临界分类、符号标尺、题设关系联动及交互界面均在本项目原创实现。
- **分发保留**：构建生成的 `kit.mjs` 文件头、每个单题 HTML 底部「许可与源码」面板、用户包中的 `THIRD_PARTY.txt` 以及源码归档中的 `vendor/physical-modelvis/LICENSE` 均保留完整的上游 MIT 版权与许可声明。

## 构建与测试依赖

- **esbuild**（`0.25.12`，MIT License）：仅在开发构建、从源码打包和本地播放器重建时通过 `package-lock.json` 安装使用；终端用户仅运行预打包的 `kit.mjs` 或打开生成的 HTML 无需安装 `esbuild`。
- **Playwright**（`requirements-dev.txt`，Apache-2.0 License）：仅用于运行 `tests/single_browser.py` 离线 Chrome 回归测试，调用本机已安装的 Chrome 浏览器，不随用户包或课件分发。
