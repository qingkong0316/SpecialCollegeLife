# SpecialLife 表现层审计报告 (AUDIT_REPORT.md)

> 审计对象：`E:\SpecialLife` 二次元大学生活模拟器（纯前端 ES5 IIFE + `Game.ui` 假-DOM 可测渲染层）。
> 审计视角：资深技术美术 / UI-UX 架构 / 前端引擎。日期：2026-10-14。
> 依据：`新一轮审计说明书.txt` 五维度。每条问题均带真实 `file:line` 证据。

---

## 1. 总体评分与缺陷全景（Executive Summary）

| 维度 | 评分 | 一句话依据 |
| :-- | :-- | :-- |
| **视觉层级** | **6/10** | ADV 舞台已分层（`scene-bg`z0/`veil`z1/`portrait`z2/`lines`z3，见 `styles/ui.css:233-251`），但全局 z-index 是散落的魔数（`30/35/40/42/43/45/46`，见 §Issue 07），且**零后处理**（无暗角/景深分离/LUT）。 |
| **动效交互** | **5/10** | 打字机 + 头像滑行 + modal/settle 渐入已具备且遵守合成器动画纪律（`tests/styles.test.js:43-65` 钉死），但**相位切换是硬切**（`js/ui.js:1097-1108` 靠 `.off{display:none}` 直切）、**数值无弹跳**（`tier-pulse` 只动 opacity，`styles/ui.css:66`）、**按钮无按下态**（全库零 `:active`）。 |
| **UI 质感** | **5/10** | 标题卡/地点弹窗有毛玻璃（`styles/ui.css:212,313`），但**只有颜色被 token 化**——字号/间距/圆角/阴影全是散落字面量（U3 债），且无统一 `.card` 底板抽象、按钮四态不完整。 |
| **系统架构** | **7/10** | 模块缝清晰（IIFE + `Game.*`）、无 `innerHTML` 源码级契约（`tests/styles.test.js:36-38`）、假-DOM 可测、render 单一入口，架构扎实；扣分在**音频缝完全不存在**（维度五＝0 能力）与呈现常量/魔数内联。 |
| —（音画合一） | **0/10** | 全库 `grep audio|bgm|sfx|.play(|new Audio` 零命中；无 BGM/BGS/SFX，亦无任何音效 Hook 预留。 |

### 最严重的 3 个「画面粗糙」核心症结
1. **完全静音（维度五）**：Galgame 的第一沉浸支柱——BGM/BGS/音效与场景切换渐变——整条缺失，连一个 `sfx()` 空钩子都没有。直接导致「带图 PPT」的空心感。
2. **相位硬切 + 数值无反馈（维度三）**：`plan↔scene↔class↔ended` 全部靠 `display:none` 生硬瞬切（`js/ui.js:1104-1108`），属性变动只做 opacity 淡变（`styles/ui.css:66` `tier-pulse`）而无 punch-scale，转场与反馈双双「没有电影感」。
3. **Design Token 债 U3 + 层级魔数（维度四/一）**：仅颜色入 token（`styles/base.css:14-54`），字号/圆角/阴影/z-index 是散落在 `styles/ui.css` 全篇的字面量，无基线、`.card` 缺失、按钮无 `:hover/:active`——质感与层级都「各写各的」。

---

## 2. 缺陷定位与代码/配置级整改方案（Issue Matrix）

| 编号 | 模块/文件路径 | 严重级别 | 当前问题描述 | 推荐修改方案（含代码） |
| :-- | :-- | :-- | :-- | :-- |
| **01** | `js/ui.js:106-109`（`btn`）、`js/ui.js:255-282`（`choose`）、`js/main.js:43`（`step`） | **High** | 全库无任何音频能力，无音效/BGM 钩子（`grep` 零命中）。UI 钮、选项、结算、场景切换皆静默。 | 新增 `js/audio.js` 深模块缝（见 §3 Quick Win 5 与 §4），暴露 `Game.audio.sfx(name)` / `bgm(id,{fade})` / `bgs(id)`；在 `btn()` 点击回调外包一层 `sfx('click')`，`choose()` 首部 `sfx('select')`，`paintStage()` 内 `bgm/bgs` 交叉淡入。模块缺席时全部走空函数守卫（仿 `js/ui.js:416` intel 缺席守卫风格）。 |
| **02** | `styles/ui.css:230-244`（`.scene` 舞台） | **High** | 场景舞台只有背景图 + 线性遮罩 + 立绘，**无暗角(Vignette)、无背景高斯模糊景深分离、无全局色彩分级**。bg 与 sprite 同清晰度→贴纸板感。 | 加静态暗角层 `.stage-vignette`（`radial-gradient` 透明中心→边缘压暗，`pointer-events:none`，走最高 layer z）；对 `.scene-bg` 在主题段加 `filter: blur(2px) brightness(...)`（**注意：filter 只能作静态规则，禁入 `@keyframes`**，`tests/styles.test.js:45`）；见 §3 Quick Win 2。 |
| **03** | `js/ui.js:1097-1108`（`render` 相位显隐）+ `styles/ui.css:3`（`.off{display:none!important}`） | **High** | 相位切换（enroll/plan/scene/class/ended）靠 `className` 硬切显隐，**无淡入淡出/遮罩溶解**，是「闪屏 PPT」主源。 | 在 `render()` 记录 `lastPhase`，相位变化时给目标容器追加一次性 `.x-fade`（`animation: panel-fade .28s ease`，只动 opacity，合成器合规）。见 §3 Quick Win 3。 |
| **04** | `styles/ui.css:35,66`（`tier`/`tier-pulse`）、`styles/ui.css:343-344`（`tier-num`） | **Medium** | 档位变化只做 `opacity .35→1`（`tier-pulse`），**数值 `.tier-num` 无任何动画**，属性增减缺 punch-scale 弹跳缩放。 | 新增 `@keyframes num-punch { 0%{transform:scale(1)} 40%{transform:scale(1.28)} 100%{transform:scale(1)} }`（只动 transform）；`renderTiers()` 在数值差分变化时对 `.tier-num` 去/加 `punch` 类重触发。见 §3 Quick Win 4。 |
| **05** | `styles/base.css:14-54`（仅颜色 token）、`styles/ui.css` 全篇（`border-radius:8/9/10/12/14/16/18px`、`font-size:.62–1.7rem`、`box-shadow` 逐处重写） | **High** | Design Token 只覆盖颜色，**字号/间距/圆角/阴影/z-index 全是散落魔数**（U3 债）；无 `.card` 底板抽象，`title-card`/`loc-card`/`nb-sec`/`advice` 各写各的圆角阴影。 | 在 `:root` 补 token 标度：`--fs-xs..--fs-2xl`、`--sp-1..--sp-5`、`--r-sm/--r-md/--r-lg`、`--sh-1/--sh-2`、`--z-*`（见 §07）；抽公共 `.card{border-radius:var(--r-lg);box-shadow:var(--sh-2);background:var(--panel)}`，各卡类只覆写差异。见 §4 Roadmap（工作量中等，非 Quick Win）。 |
| **06** | `styles/ui.css:76-85`（基础 `button` 全态） | **Medium** | 按钮仅 Normal + `:disabled`（`opacity:.45`），**全库零 `:active`**，`:hover` 只给了 `button.loc`（`styles/ui.css:287`）。choice/title/act/advice 钮均无悬停/按下反馈。 | 给基础 `button` 补 `:hover/:active/:focus-visible`（见 §3 Quick Win 1）；所有派生钮类自动继承，一处覆盖全站。 |
| **07** | `styles/ui.css:164,166,177,225,305,312,381,401,407` | **Medium** | z-index 为裸写魔数：`tutorial40 / tut-hi42 / tut-bubble43 / hud30 / settle-flash35 / loc-modal46 / timetable45 / notebook45 / scene 内 0-3 / map 内 1-6`，无分层规范、易撞层（如 tutorial 遮罩 40 < loc-modal 46）。 | 引入 `--z` 分层标度并替换：`--z-bg:0; --z-fx:5; --z-sprite:10; --z-light:15; --z-hud:30; --z-advice:35; --z-guide:40; --z-panel:45; --z-modal:46; --z-toast:60`（对应标准渲染树 Background→FX→Sprites→Overlay Lighting→HUD→Modals→Transitions）。见 §3。 |
| **08** | `index.html:5`（`viewport-fit=cover`）+ `styles/ui.css:2`（`#app padding:12px`） | **Medium** | 声明了 `viewport-fit=cover`（为刘海屏预留）**却全库零 `env(safe-area-inset-*)`**（grep 无命中），iOS 异形屏内容会被圆角/Home 条遮挡；`settle-flash`/`hud` 固定边距无避让。 | `#app` padding 改 `calc(12px + env(safe-area-inset-top)) … calc(12px + env(safe-area-inset-bottom))`；`settle-flash` 底部改 `calc(78px + env(safe-area-inset-bottom))`。 |
| **09** | `styles/ui.css:261,304,226` | **Low** | 非 16:9 / 窄屏易破的绝对像素：`map-canvas min-width:660px`（小屏强制横滚）、`settle-flash bottom:78px`、`hud margin:-12px` 与 `#app padding:12px` 耦合魔数联动。 | `settle-flash bottom` 与 `hud` 负边距改用 token（`--sp-*`）并与 `#app` padding 同源；`map-canvas` min-width 保留但外层 `.map-grid` 已 `overflow:auto`（`styles/ui.css:259`）作横滚兜底——补注显式说明即可。 |
| **10** | `styles/ui.css:313`（`.loc-modal backdrop-filter:blur(3px)`） | **Low** | 地点弹窗遮罩的 `backdrop-filter` 写在基础规则、**未像标题卡（`styles/ui.css:212`）用 `@media (hover:hover) and (pointer:fine)` 收口**，移动端 GPU 每帧重等高斯——与 U2 流畅度纪律不一致。 | 把 `backdrop-filter` 移入 `@media (hover:hover) and (pointer:fine)`，非精确指针设备只留 `background:rgba(20,30,44,.5)` 半透明底。 |
| **11** | `js/dialogue.js:18-23`（`tick`） | **Low** | 打字机每 tick 恒定出 `speed` 字，**无标点停顿**（，。！？不额外延时），节奏机械；行距已达 `line-height:1.6`（`styles/ui.css:247`）合规。 | 在 `tick()` 内检测 `t[sess.pos]` 是否为句读，命中则临时把下一 tick 的 `pos` 增量置 0（停顿一帧），纯内核改动、零 DOM、不破假-DOM 测试。 |
| **12** | `styles/ui.css:304-309`（`settle-flash`/`flash-in`） | **Low** | 结算浮条只 `opacity+translateY` 渐入，无「到账」弹跳，与 04 同源——正负差分数字缺色彩/尺寸强调。 | `flash-line` 按符号上色（`+`→`--energy`、`−`→`--stress`，token 已存在 `styles/base.css:24-25`），并对首行加 `num-punch`（复用 04）。 |

---

## 3. 即时落地行动清单（Phase 1: Quick Wins，约束：ES5 / 无 innerHTML / `@keyframes` 仅 transform+opacity / 复用现有 token）

> 每条均可直接粘贴；`@keyframes` 一律只动 `transform/opacity`，不破 `tests/styles.test.js:43-65` 合成器钉。

### Quick Win 1 — 按钮四态一次到位（Issue 06）
追加到 `styles/ui.css` 基础 `button` 块之后（`:root` 需已含 `--accent` 等，见 `styles/base.css:23`）：
```css
/* Issue 06：全站按钮四态（Normal 在 76-80 已有，此处补 Hover/Pressed/Focus） */
button:hover  { border-color: var(--accent); background: var(--panel); }
button:active { transform: translateY(1px) scale(.98); filter: none; }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button:disabled:hover { border-color: var(--off); background: var(--panel-2); } /* 禁用钮不响应 hover */
/* 主行动钮（advance / loc-card-go / advice-go 均用 --accent 底）按下态保留反色 */
button.advance:active, button.loc-card-go:active, button.advice-go:active {
  background: var(--fg); color: var(--bg); }
```
> 说明：`:active` 用 `transform` 位移而非改 `box-shadow`（后者逐帧重绘，且此处是瞬态非 `@keyframes`，但仍优先合成器属性）。

### Quick Win 2 — 舞台暗角 + 背景景深分离（Issue 02）
`js/ui.js:120-123` 舞台节点区，`sceneVeil` 之后加一个静态暗角层：
```js
var sceneVignette = el('div', 'stage-vignette off'); // 静态叠层，随主题显隐
```
并在 `js/ui.js:141` 装配链里 `panelScene.appendChild(sceneVignette);`（放在 `boxLines` 之前、立绘之后，作 Overlay Lighting 层）。`styles/ui.css` `.scene-veil`（235）之后追加：
```css
/* Issue 02：静态暗角 + 背景高斯景深（filter 仅静态规则，禁入 @keyframes） */
.stage-vignette { position: absolute; inset: 0; z-index: 1; pointer-events: none;
  box-shadow: inset 0 0 120px 30px rgba(10,16,26,.55);
  background: radial-gradient(120% 90% at 50% 42%, transparent 55%, rgba(10,16,26,.35) 100%); }
body.theme-dark .stage-vignette { box-shadow: inset 0 0 140px 40px rgba(6,10,18,.7); }
.scene-bg { filter: blur(1.5px) saturate(.96); }            /* 背景退后、立绘在前 */
body.theme-dark .scene-bg { filter: blur(1.5px) brightness(.55) saturate(.85); } /* 与 237 合并 */
```
> `paintStage()`（`js/ui.js:185-199`）里在 `phase==='scene'` 时把 `sceneVignette.className='stage-vignette'`，非场景相置 `off`（沿用现有 `.off` 契约，不新增 innerHTML）。

### Quick Win 3 — 相位淡入转场封装（Issue 03）
`js/ui.js` 的 `mount` 闭包内，`render()` 定义（1089）之前加一次性淡入类与差分：
```js
var lastPhase = phase;
```
在 `render()`（1089）末尾 `renderTutorial()` 调用之前插入：
```js
/* Issue 03：相位切换硬切→淡入（一次性类，靠重挂触发，无计时器，假-DOM 可测） */
if (phase !== lastPhase) {
  var host = (phase === 'scene') ? panelScene
           : (phase === 'enroll') ? panelActs : panelActs;
  host.className += ' x-fade';
  lastPhase = phase;
}
```
`styles/ui.css` 追加（只动 opacity，合规）：
```css
@keyframes panel-fade { from { opacity: 0; } to { opacity: 1; } }
.x-fade { animation: panel-fade .28s ease; }
@media (prefers-reduced-motion: reduce) { .x-fade { animation: none; } }
```

### Quick Win 4 — 数值 punch-scale 弹跳（Issue 04）
`js/ui.js:336-342` `tierNode()` 中，`.tier-num` 生成处改为可打标记：把
```js
t.appendChild(el('span', 'tier-num', valText));
```
改为（差分由 mount 域 `prevVals` 记录，仅当该 key 值变化时挂 `punch` 类；renderTiers 头部维护）：
```js
var changed = (prevTier[key] !== undefined && prevTier[key] !== valText);
prevTier[key] = valText;
t.appendChild(el('span', 'tier-num' + (changed ? ' punch' : ''), valText));
```
（在 `renderTiers` 外 `var prevTier = {};`）。`styles/ui.css:66` `tier-pulse` 之后追加：
```css
/* Issue 04：数值到账弹跳（只动 transform，合成器合规） */
@keyframes num-punch { 0% { transform: scale(1); } 40% { transform: scale(1.28); } 100% { transform: scale(1); } }
.tier-num.punch { animation: num-punch .4s ease; }
.tier-num { display: inline-block; } /* transform 需 inline-block 才生效 */
@media (prefers-reduced-motion: reduce) { .tier-num.punch { animation: none; } }
```

### Quick Win 5 — 音频缝最小落地（Issue 01，占位即赢）
新建 `js/audio.js`（零依赖，`index.html` 里放在 `js/ui.js` 之前加载），先落「安全空实现」缝，素材到位只换本文件：
```js
// js/audio.js — 音频缝：缺席/无素材一律静默空实现，绝不影响复放与假-DOM 测试
(function (root) {
  'use strict';
  var G = root.Game = root.Game || {};
  var AC = null, cur = { bgm: null, bgs: null }, gain = {};
  function ctx() {
    if (AC) return AC;
    var Ctor = root.AudioContext || root.webkitAudioContext;
    try { AC = Ctor ? new Ctor() : null; } catch (e) { AC = null; }
    return AC;
  }
  function node(name) { if (!gain[name] && ctx()) { gain[name] = ctx().createGain(); gain[name].connect(ctx().destination); } return gain[name]; }
  function sfx(name) {
    var a = ctx(); if (!a || !SFX[name]) return;      // 素材未配→完全静默（当前全空）
    try {
      var el = new Audio(SFX[name]); el.volume = 0.5; el.play().catch(function () {});
    } catch (e) {}
  }
  // 场景切换交叉淡入：fade 秒内旧轨淡出、新轨淡入（合成器外的定时走 AudioContext）
  function bgm(id, opts) { /* TODO：素材到位后接 <audio> loop + crossfade */ cur.bgm = id; }
  function bgs(id, opts) { cur.bgs = id; }
  var SFX = { click: '', select: '', settle: '', page: '' };  // 键先钉，值待素材
  G.audio = { sfx: sfx, bgm: bgm, bgs: bgs, SFX: SFX, mute: function () {} };
})(typeof window !== 'undefined' ? window : globalThis);
```
`js/ui.js:106-109` `btn()` 内 `b.addEventListener('click', fn)` 包一层钩子（模块缺席守卫）：
```js
b.addEventListener('click', function (e) {
  if (root.Game.audio) root.Game.audio.sfx('click');
  fn(e);
});
```
`choose()`（`js/ui.js:255`）首行 `if (G.audio) G.audio.sfx('select');`；`buildFlash()`（`js/ui.js:283`）末 `if (G.audio) G.audio.sfx('settle');`；`paintStage()`（`js/ui.js:185`）据 `LOC_BG` 触发 `G.audio.bgm/bg s` 交叉淡入。全部走缺席守卫——无素材/无模块时零副作用，不破 byte-stable 复放。

---

## 4. 资产与工具链扩展建议（Phase 2: Roadmap）

1. **Design Token 全量收口（Issue 05，U3 债偿还）**
   在 `styles/base.css:35` `:root` 追加非色 token 标度，并把 `styles/ui.css` 的圆角/阴影/字号/间距/z-index 逐处替换为引用：
   ```css
   --fs-xs:.72rem; --fs-sm:.86rem; --fs-md:1rem; --fs-lg:1.25rem; --fs-xl:1.7rem;
   --sp-1:4px; --sp-2:8px; --sp-3:12px; --sp-4:16px; --sp-5:24px;
   --r-sm:8px; --r-md:12px; --r-lg:16px; --r-pill:999px;
   --sh-1:0 2px 6px rgba(20,30,44,.16); --sh-2:0 10px 28px rgba(20,30,44,.22);
   --z-bg:0; --z-fx:5; --z-sprite:10; --z-light:15; --z-hud:30;
   --z-advice:35; --z-guide:40; --z-panel:45; --z-modal:46; --z-toast:60;
   ```
   抽公共底板 `.card`（`loc-card`/`nb-sec`/`advice`/`title-card` 复用），只覆写差异。建议在 `tests/styles.test.js` 加一条「ui.css 裸写 `z-index:` 数字须为 0/1/2/3（组件内相对层）之外的顶层值一律走 `--z-*`」的静态钉，防回归。

2. **音频素材与 BGM/BGS 交叉淡入管线**（Issue 01 完整版）：在 `audio.js` 实装双轨 gain 包络（`AudioParam.linearRampToValueAtTime`），场景切换时旧轨 fade-out × 新轨 fade-in；`LOC_BG`（`js/ui.js:30-46`）扩一张「地点→BGM/BGS」映射表；用户手势后 `ctx().resume()`（浏览器自动播放策略）。

3. **立绘差分与登场缓动**：`NPC_PORTRAIT`/`NPC_MOODS`（`js/ui.js:48-53`）已具表形。补 `@keyframes sprite-in`（`transform: translateY + scale + opacity`，合成器合规），在 `paintStage()` 挂 `scene-portrait` 时触发一次；差分集扩到喜/怒/哀/惊四表情 × 明暗两套，走 `assets/img/portrait/` 具名，路径口径同 `js/ui.js:185-199`。

4. **粒子/环境特效层（落叶/光斑）**：新增标准渲染树的 `Environment FX` 层（`--z-fx`），用一个 `pointer-events:none` 的 `div.fx-layer` 承载；粒子 CSS `@keyframes` 只动 `transform/opacity`（守 `tests/styles.test.js:43-65`），避免逐帧改 `top/left`；黄金段暖光光斑可与现有 `.lit-golden`（`styles/ui.css:94,101-105`）overlay 协同。

5. **手机 UI 系统扩展**：笔记本（`js/ui.js:626-655`）、课表（`js/ui.js:596-623`）、地点弹窗（`js/ui.js:479-524`）已是「浮层卡」雏形。抽一个统一 `openOverlay(kind)` 缝 + `.sheet` 组件（走 `--z-modal`/`--z-panel`），新增聊天/邮件/日程 App 时只注册 `kind→render 函数`，复用 modal-in 渐入（`styles/ui.css:317,333`）与 safe-area 避让（Issue 08）。

6. **色彩分级 / 全局 LUT 近似**：在 `:root` 与 `body.theme-dark` 各定义一组「分级乘子」变量（暖/冷段），对 `.scene` 舞台套一层 `overlay` 混色伪元素（`mix-blend-mode: soft-light`，静态、非 `@keyframes`），把现有 `.lit-*`（`styles/ui.css:91-94`）从「filter 亮度」升级为「段色温叠加」，与昼夜 token（`theme-dark`）联动。

---

*审计基线：本轮已核实现有能力（打字机 + 可调速 `js/ui.js:176-223`、ADV 分层 `styles/ui.css:233-251`、昼夜自动 `js/ui.js:367-370`、毛玻璃 `styles/ui.css:212,313`、合成器动画钉 `tests/styles.test.js:43-65`、头像滑行 `styles/ui.css:302`、地点弹窗/课表/笔记本/建议横幅 `js/ui.js:479-562`、颜色 token `styles/base.css:14-54`）——以上按现状记分，不重复列为缺口。*
