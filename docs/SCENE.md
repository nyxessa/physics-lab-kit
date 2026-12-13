# 单题场景 v1

普通备课优先使用下方的题面录入。已有[单题场景](../examples/平抛落点.json)仍可按[原有命令](KIT-SOURCE.md#生成一道平抛题)校验和渲染。题意、图示和适用条件由教师或 Agent 核对。

## 第六轮的实验条件

- 各独立初值和题给条件都有滑块及精确输入。额外独立量可写 `"variables":{"massRatio":{"value":4,"label":"B 与 A 的质量比","min":0.01}}`。label 为 2 至 24 字的中文含义，兼容原来的数值写法。内部键只用于公式和 CLI。课程页用原生 MathML 展示物理定义，优先取能单独反解的第一条关系。非唯一或此刻分母为零时显示代入后条件，不猜分支。原始录入与 from 留在场景和讲义中。
- 初值的单位在打开课件时固定。符号题的独立量以题给量或其组合为单位，带撇号表示当前量。等式与比值中的物理量随当前条件变化。数值题经换算的原单位记录在可选的 displayUnits 中，如 m1 为 g。输入框按原单位，求解仍用 SI。符号题时间、速度、位置读数沿用打开时的标尺。下载场景重新生成课件后，以新场景为基准。
- 默认按题意联动。独立探索从当前有效状态开始，解除公式和比值，物理模型自身的几何、方向约定和定律仍生效。返回联动恢复切换前的设置。探索中另存的独立变式带 independent: true，不含 relations、variables、ratios，重开仍是独立模式。需要原关系时打开原课件。旧包不识别新增字段。

## 第五轮的题设关系

老师提供题目，Agent 确定模型、独立量、等式、方向与分支。工具解析算式，移项或合并一次项，核对量纲，按依赖顺序求值，并把解代回原等式。支持全部五类模型，运动几何与求解范围不变。联动模式展示代入后的原式和解式。受约束的量在该模式只读。

例如两车动能相等，B 向左，B 的质量为 A 的 n 倍。将下列内容另存为 case.json。

```json
{
  "model":"collision-1d",
  "variables":{"n":{"value":4,"min":0}},
  "m1":"500 g",
  "m2":{"expr":"n*m1","from":"B 的质量是 A 的 n 倍"},
  "v1":"6 m/s",
  "v2":{"eq":"m1*v1^2=m2*v2^2","branch":"negative","from":"初动能相同，B 向左"},
  "d":"9 m",
  "kind":"elastic"
}
```

```powershell
node ./kit.mjs teach case.json --out first
node ./kit.mjs variant first/scene.json --set n 9 --out second
node ./kit.mjs variant first/scene.json --set n 9 --check second
```

n 从 4 改为 9 后，B 的质量由 2 kg 变为 4.5 kg，初速度由 −3 m/s 变为 −2 m/s。质量必须为正，n 取 0 会触发校验。已有输出目录不会被覆盖。

- `variables` 收录额外独立量，最多 16 个。名称以英文字母开头，最多 16 个字母、数字或下划线，不能与本题字段或函数重名。无量纲系数用数字，额外带单位量用 SI 字符串如 `"3 A"`。可写 `{"value":1,"min":0,"max":5}` 声明含端点的演示范围，min 和 max 都可省略，单位同 value。图读值可用 diagram，未指定的独立系数可用 `{"demo":1}`。
- `expr` 给出右式，`eq` 给出完整等式，放在需要求解的字段位置。可引用模型独立量、其他关系确定的量、目标端点 a 与 b 以及 variables 中的名字。纯数字无量纲。支持显式乘除、加减、括号、sqrt、abs、−6 至 6 的整数次幂。不能调用任意代码，单式最长 320 个字符、120 个词法单元。from 为不超过 80 字的条件摘要。
- 等式允许待求量多次出现且能化成一次方程，或只出现一次可通过四则移项。平方关系需用 branch 明确平方项底数的正负，positive 取正支，negative 取负支。多个未知量须能逐项求出，不解循环方程组。仅凭量纲或数值成立无法确认 Agent 是否翻译对了原题。
- 场景沿用 v1，附加 relations、variables 及 formula 来源。旧版工具不识别这些扩展。CLI 和网页均检查缓存结果，直接覆盖派生量会失败。另存 JSON 后用同版 render 重开，原式及联动保持。公式决定的量不响应相应的预设按钮。

## 第四轮的标尺与系数

工具支持数值题、已知比例、自由符号和这些条件的组合。用 `node ./kit.mjs models` 查看 teaching.symbolExamples。题目明确给物理量之间的比值时，用 `{"ratio":数值}` 代替原任务中相应的带单位字符串。未给数值的独立字母写同名字符串并加 `"symbolic":true`。自由符号的演示系数只是选取一个状态来画图，不能从其反推绝对量。缺少必要条件的数值题仍需补问。

|模型|标尺与可调系数|
|---|---|
|平抛|T = √(2H/g)，V = H/T。v0、a、b 分别使用 v₀/V、a/H、b/H，落点满足 X/H = v₀/V。|
|双斜轨|速度 V = √(2gh)，时间 T = h/V，冲量 mV。独立系数 k = m乙/m甲，直接填数值或符号 k。|
|分区场|以 L、v₀、L/v₀ 为尺度。E、B、D 分别用 α = \|q\|EL/(mv₀²)、β = \|q\|BL/(mv₀)、δ = D/L 表示。电荷符号单独处理，方向为负的独立符号写 -q、-E、-B。|
|直线碰撞|以 d、m₁、V 作标尺，m2 可填 m₂/m₁，速度符号可调 v₁/V、v₂/V。|
|电路|内阻正时可令 R = λr，峰值条件为 λ = 1。|

例如 `{"model":"dc-load","E":"12 V","r":{"diagram":"2 Ω"},"R":{"ratio":3}}`，改变 r 后 R 自动跟随。用 `variant base/scene.json --ratio R 1 --out peak` 改比值。题给比值另存于场景 ratios，来源为 ratio，修改后为 variant。工具会拒绝与系数不一致的派生量。没有指定比例的独立字母在 CLI 只改单个量时仍保持其他量不变，例如单独将 H 变为 4H 时若目标位置不变，其 a/H 和 b/H 均除以 4。网页直接调节显示的各系数。

场景中的 parameters 和 CLI result 保留计算用的数值，包括供上游计算用的内部标尺。展示层和讲义按物理标尺输出，符号场景不得把这些内部数值解释为给定的 SI 量。ratio 用于表内的固定关系，其他可表达的题意用上节的 eq 或 expr。

## 模型选择

五种模型共用 teach、variant、--check、validate 和 render。下方平抛流程同样适用。运行 `node ./kit.mjs models` 读取 scope、parameters、example，平抛示例在 teaching.example。逐项录入条件，不能把计算结果当成可调参数。场景文件统一用 SI 单位和逐项来源，课堂演示只嵌入本题状态。

|模型|原始任务字段|联动与限制|
|---|---|---|
|double-ramp|h、m、k、g|水平段长 2h，乙质量 km，k 在 0.1 至 30 之间。光滑等倾角 30°，乙在中点，首碰弹性。按下一事件依次推进，到第二碰前止。|
|field-transfer|m、q、v0、E、B、L、D|沿 +x 入射。E 向上正，B 纸外正，q 带符号。q 和 B 非零。电场段末态决定回旋圆，取第一个触屏或返回事件，返回时再过电场。无重叠区，忽略重力。|
|collision-1d|m1、m2、v1、v2、d、kind|光滑直线，左 A 右 B，向右正。仅 v1 > v2 时碰撞。kind 只能取 elastic 或 stick。|
|dc-load|E、r、R|E 为电动势。单一纯电阻供电，峰值和等功率点解析计算。r = 0 时没有有限峰值。|
|horizontal-projectile|H、v0、g、target|见下方完整示例。|

例如 `{"model":"field-transfer","m":"1 mg","q":"1 μC","v0":"3 m/s","E":"4 N/C","B":"1.5 T","L":"3 m","D":"7 m"}`。从其交付目录 beam 用 `node ./kit.mjs variant beam/scene.json --set B "-1.5 T" --out reverse` 反转磁场。单个变式只能改一个独立量。符号题用代表值驱动动画，保留模型给出的一般关系，未提供通用符号推导。

## 教师交付流程

在解压目录中执行 `node ./kit.mjs models` 查看 `teaching`。Agent 另建输入文件，按原单位抄写数值。例如 `q1.json` 可写为

```json
{
  "model": "horizontal-projectile",
  "H": "320 cm",
  "v0": "27 km/h",
  "g": "10 m/s²",
  "target": {"a": "600 cm", "b": "800 cm", "ends": "[)"}
}
```

- 须明确给出目标。无目标写 `null`。两端均须写单位，`ends` 的四种写法为 `[]`、`[)`、`(]`、`()`。不接受无单位数值、任意扩展字段或外部表达式。原题图上有明确数值时可写 `"H":{"diagram":"320 cm"}`。
- 独立字母及比值的录入规则见上表。数值题中没有给出的条件不能擅自补全。

```powershell
node ./kit.mjs teach ./q1.json --out ./q1
node ./kit.mjs variant ./q1/scene.json --scale H 0.5 --out ./q2
node ./kit.mjs variant ./q1/scene.json --scale H 0.5 --check ./q2
node ./kit.mjs variant ./q1/scene.json --set v0 "36 km/h" --out ./q3
```

每个 `--out` 新建目录并写入 `lesson.html`、`scene.json`、`notes.txt`。已有目录拒绝覆盖。`--check` 根据相同输入、操作和工具版本重算，逐一核对三个文件，不写磁盘。每次变式只修改一个独立量，明确给定的比例保持联动。变式比较在讲解文件和命令返回的 `change` 中，单题 HTML 不携带另一题的状态。

成功输出含 `answer`、`files`、`checks`。独立复核用规范化后 SI 数值的十进制表示比较 2Hv₀² 与 ga²、gb²，另核对时间、射程、速率范围和开闭性。如与计算核心的浮点判定冲突，报 `CHECK_FAILED` 并停止交付。此检查不涵盖录入前的题意，也不能保证对超出 JavaScript 数值精度的输入无损。CLI 不自动打开浏览器。

## 选模与来源

- 水平向右抛出，视为质点。重力恒定，忽略空气阻力，地面水平。原点在抛出点正下方，向上为 y 正向。首次触地即停止。斜抛、斜面、阻力、月坑边缘或反弹需要其他模型。
- 用 SI 单位。缺少决定答案的条件时先补问，不能用猜测的数据作答。符号题保留符号推导，用来源为 `demo` 的代表值绘图。图中只画出相对位置时，不能按示意图比例填数。
- 不支持任意脚本、图片、外部资源及五页播放器存档。只填写必要的纯文本标题，避免带入本机路径和整卷内容。

| 字段 | 约定 |
|---|---|
| `format`、`version`、`model` | 固定为 `"physics-lab-kit.scene"`、数字 `1`、`"horizontal-projectile"` |
| `title` | 非空纯文本。建议不在标题里写死可调量的数值 |
| `parameters` | `H` 为高度，单位 m，须大于 0。`v0` 为水平速率，单位 m/s，允许 0。`g` 为重力加速度大小，单位 m/s²，须大于 0 |
| `target` | 可省略。提供时需有 `a`、`b`（单位 m，0 ≤ a ≤ b）和布尔值 `includeA`、`includeB`，分别表示计入左、右端点 |
| `sources` | 对 `H`、`v0`、`g` 以及目标存在时的 `a`、`b` 逐一注明 `given` 题给、`diagram` 图读、`demo` 演示尺度或 `variant` 变式 |

页面可用滑块或数字框调整条件与目标端点。改变给定值或图读值后，另存场景会把相应来源改为变式。平抛演示用时 4 秒，其余运动课件 9 秒。平抛轨迹等比例绘制，速度箭头沿切线，速度条的中线为零。

## 独立验算

由 x = v₀t、y = H − gt²/2，令 y = 0，取正根 T = √(2H/g)，射程 X = v₀T。上述量和命中条件从输入联动计算，不写入场景。只改变高度 H → kH（k > 0）时，T 和 X 乘 √k，命中速率两界除以 √k。若 v₀ = 0，射程始终为 0。

`models` 返回参数和约束。`validate` 和 `render` 的成功输出含 `ok: true`、来源和 `result`。后者包含 `T`、`X`、`hit` 和 `speeds`。无目标时后两项为 null。命中速率下界为 a/T，上界为 b/T，开闭性继承目标端点。判定使用未按界面精度舍入的计算值。

| 条件 | speeds.kind | 可行速率 |
|---|---|---|
| a < b | interval | 由 min、max 和 includeMin、includeMax 决定 |
| a = b 且两端均计入 | single | 仅 a/T |
| a = b 且任一端排除 | empty | 无解 |

失败时标准输出仍为 JSON，退出码非零。例如 g = 0 时返回 `error.code = INVALID_NUMBER`、`error.path = $.parameters.g` 和修正提示 `error.hint`。遇到 `OUTPUT_EXISTS` 请为 `--out` 另选新文件名。原场景及已有输出不会被改写。
