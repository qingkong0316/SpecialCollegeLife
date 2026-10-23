# 毛玻璃质感与界面精致度 · 调研与落地口径（2026-10-23）

> 用户指令：把很多对话框改成透明毛玻璃质感，显得更高级；同时优化其他能变美观的细节。
> 本文先给结论与出处，再给本仓的 token 参数、最坏背景对比度估算和降级矩阵。
> 现场手感优先：若实机看上去「糊、脏、字发虚」，按 §4 的旋钮回调，不把本文当教条。

## 1. 结论先行

1. **透明是增强，不是可读性的前提。** 玻璃层必须在浏览器不支持模糊、系统开了「降低透明度/高对比」、或背景过于复杂时，退化成足够实的 tint 或 `--panel` 实底。
2. **只给高价值表面用玻璃**：对白框、选项、地点详情、设置抽屉、引导气泡、线索 toast、笔记本/课表/技能树这类「盖在游戏上的面」。流内小卡（今日提醒/地图工具条/资源卡）只加「高光边 + 微渐变」，不逐帧 blur。
3. **blur 只在精确指针设备开**，沿用本仓 Issue 10/U2 纪律；触屏端用更实的 tint 保帧率。blur 取 12px，落在调研建议的 8–14px 区间，不做大面积全屏 blur。
4. **可读性用最坏背景反推 alpha**：浅主题玻璃 `.82`、强档 `.90`；深主题 `.84`、强档 `.90`。正文/次要文字在纯黑、纯白两种极端背景下的合成对比度都过 WCAG AA 4.5:1（见 §3）。
5. **质感不只靠 blur**：1px 半透明描边 + 顶部内高光 + 柔和外阴影 + 极轻斜向渐变（sheen）才是「玻璃」；只加 blur 会像磨砂塑料。

## 2. 证据与出处

| 来源 | 关键结论 | 对本仓的约束 |
|---|---|---|
| [NN/g · Glassmorphism](https://www.nngroup.com/articles/glassmorphism/) | 玻璃能建立层次与景深，但过度使用会带来可访问性与可用性问题 | 只用于浮层/对话框，不做全站玻璃；每块玻璃内部仍要有清晰的实底结构 |
| [MDN · backdrop-filter](https://developer.mozilla.org/en-US/docs/Web/CSS/backdrop-filter) | 只作用于元素背后；会建立层叠上下文；Safari 长期需要 `-webkit-` 前缀 | 基础规则不写 blur；精确指针媒体查询内成对写 `-webkit-backdrop-filter` 与 `backdrop-filter` |
| [WCAG 2.2 · 1.4.3 对比度（最低）](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) | 正文文字与背景 ≥ 4.5:1 | 用 token 反推 alpha；降透明/高对比回退实底 |
| [WCAG 2.2 · 1.4.11 非文本对比度](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | 控件边界/焦点态 ≥ 3:1 | 玻璃描边不能是唯一边界；焦点环继续走 `--accent/--gold` 实色 |
| [MDN · prefers-contrast](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-contrast) | 用户可要求更高对比度 | `prefers-contrast: more` 时玻璃换 `--panel`、blur 关 |
| [MDN · prefers-reduced-transparency](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-transparency) | 系统级「降低透明度」偏好（支持面仍有限，但无副作用） | 与高对比同一回退块处理 |
| [Eule Institute · Glassmorphism Best Practices](https://euleinstitute.com/en/blog/glassmorphism/) | 背景变化时玻璃上的 4.5:1 很难保证；需要更实的 tint/文字蒙层 | 对白框只放 `--fg` 正文；次要小字放在强档 tint 或实底卡内 |
| [BuildMVPFast · Liquid Glass CSS Guardrails](https://www.buildmvpfast.com/blog/liquid-glass-css-backdrop-filter-recipes-2026) | 玻璃应做成「三档阶梯」：可读实底 → 现代引擎磨砂；减少透明度媒体查询在 Safari 不可检测，不能把透明当默认 | 本仓不写 `@supports` 分支（会撞现有 backdrop-filter 静态钉），改为：所有设备先吃可读 tint，精确指针再加 blur；高对比/降透明直接实底 |
| [MDN BCD #25914](https://github.com/mdn/browser-compat-data/issues/25914) | Safari 18 仍可能需要 `-webkit-` 前缀 | 两条声明成对出现 |

## 3. 本仓参数与最坏背景估算

### 3.1 Token（`styles/base.css`）

| Token | 浅主题 | 深主题 | 用途 |
|---|---|---|---|
| `--glass-tint` | `rgba(246,248,249,.82)` | `rgba(24,32,42,.84)` | 对白框、选项（内容以 `--fg` 为主） |
| `--glass-tint-strong` | `rgba(246,248,249,.90)` | `rgba(24,32,42,.90)` | 设置抽屉、地点卡、引导气泡、线索 toast、全屏浮层（含 `--muted` 小字） |
| `--glass-line` | `rgba(27,36,39,.12)` | `rgba(255,255,255,.16)` | 1px 发丝描边 |
| `--glass-edge` | `rgba(255,255,255,.60)` | `rgba(255,255,255,.14)` | `inset 0 1px 0` 顶部高光 |
| `--glass-shadow` | `0 18px 44px rgba(20,30,44,.26)` | `0 18px 44px rgba(0,0,0,.52)` | 浮层景深 |
| `--glass-filter` | `blur(12px) saturate(1.18)` | 同左 | 只在 `(hover:hover) and (pointer:fine)` 内使用 |
| `--glass-sheen` | 白 32% → 透明的 155° 渐变 | 白 10% → 透明 | 斜向高光，补「玻璃」材质感 |

### 3.2 最坏背景合成对比度（sRGB 近似）

| 场景 | 合成底色 | 文字 | 估算对比度 | 判定 |
|---|---|---|---|---|
| 浅主题 tint .82 压在纯黑上 | ≈ `#c2c4c5` | `--fg #1b2427` | ≈ 8.7:1 | 过 AA |
| 浅主题 strong .90 压在纯黑上 | ≈ `#d8dadb` | `--muted #55625f` | ≈ 4.9:1 | 过 AA |
| 深主题 tint .84 压在纯白上 | ≈ `#40474f` | `--fg #ece6d8` | ≈ 7.5:1 | 过 AA |
| 深主题 strong .90 压在纯白上 | ≈ `#323a43` | `--muted #9aa6a4` | ≈ 5.3:1 | 过 AA |
| 深主题 strong .90 压在纯黑上 | ≈ `#161d26` | `--muted #9aa6a4` | ≈ 9.6:1 | 过 AA |

> 结论：强档 tint 是「带次要小字的玻璃面」的安全档；tint 档只给 `--fg` 正文用。
> 对白框里的 `--fg` 在最坏背景下仍有 7.5:1 以上余量。

### 3.3 表面清单

| 表面 | 处理 |
|---|---|
| `.scene-lines` 对白框 | tint + sheen + 发丝边 + 外阴影 + 顶部高光；精确指针加 blur |
| `.scene .choices button` 选项 | 同上；hover 升到 strong + 金色描边；不再走纸纹（纸纹不透明会杀死玻璃） |
| `.loc-card` 地点详情 | strong + sheen；**不叠第二层 blur**（`.loc-modal` 已经把背后虚化） |
| `.settings-sheet` 设置抽屉 | strong + sheen + blur（局部，非全屏） |
| `.notebook` / `.timetable` / `.skill-tree` | strong + sheen；**不做全屏 blur**（大面积高斯会拖帧） |
| `.tut-bubble` 引导气泡 | strong + sheen + blur；保留金色描边（引导强调） |
| `.clue-toast` 线索提示 | strong + sheen + blur；保留金色描边（获得线索的强调） |
| `.arrival-pick-hint` 抵达选行动提示 | 小玻璃胶囊，strong + blur，避免浅字直接压在场景图上 |
| `.today-card` / `.map-tools` / `.stat-card` | 只加 sheen + 顶部高光，不加 blur（流内、背后无复杂内容） |

## 4. 降级与旋钮

- **触屏/无精确指针**：没有 blur，吃同一 tint；tint alpha 已按最坏背景反推，仍可读。
- **`prefers-contrast: more` / `prefers-reduced-transparency: reduce`**：tint 换 `--panel`，`--glass-filter: none`，sheen 撤下。
- **觉得糊**：先降 `--glass-filter` 的 blur 到 8px；再降 `saturate` 到 1.08；不要先加 alpha（会失去玻璃感）。
- **觉得字发灰**：把该表面的 tint 档升一档（tint → strong），或把次要小字移出玻璃面。
- **觉得太亮/太脏**：sheen 的白色 alpha 各降 0.08；不要把描边去掉，描边是控件的非文本边界。
- **性能吃紧**：优先去掉 `.settings-sheet` 的 blur（面积最大），保留对白框/选项的 blur；全屏浮层本来就不 blur。

## 5. 刻意不做

- 不做全站 `backdrop-filter`（导航栏、每张卡都 blur 会掉帧，也失去层次）。
- 不给玻璃面加 `will-change: backdrop-filter`（常驻显存，收益低）。
- 不用全局 `opacity` 模拟透明（会连带子元素一起变淡）。
- 不把「透明度」当成禁用态/选中态的唯一信号（继续用描边、文字、图标）。
- 不引入新色相：玻璃只复用现有中性色与青/金强调色。
