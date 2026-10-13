# 表现层大重构（P3e 呈现层架构整备）Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 按 `AUDIT_REPORT.md` 的结构性缺口，把表现层从「逐处硬写、相位硬切、完全静音、浮层各写各的」重构为「Design Token 收口 + 音频深模块缝 + 转场/反馈层 + 浮层统一缝」四大子系统，每波独立可验收、不破三条铁律。

**Architecture:** 全程「呈现层只读、零写 state、零抽样」不变；音频是新增的、缺席守卫包裹的深模块（素材缺位时全静默，绝不影响 byte-stable 复放）；所有 `@keyframes` 只动 `transform/opacity`（合成器钉 `tests/styles.test.js:43-65`）；所有 DOM 用现有 `el()`/`clear()` 工厂（源码级无 `innerHTML`，`tests/styles.test.js:36-38`）；DOM 契约只增不减——现有 ui-smoke 钉的 class 名/开合行为一律保持，重构只动内部装配方式。

**Tech Stack:** 纯前端 ES5 IIFE（禁 ES2015 计算键/`Array.find`）、`Game.*` 命名空间、`node --test`（`node tests/run.js`）、假 DOM 测试（`tests/fake-dom.js`）、Web Audio（可选、缺席即静默）、CSS 自定义属性 token。

**Spec:** `E:\SpecialLife\AUDIT_REPORT.md`（本计划据其 12 项 Issue + Phase-2 Roadmap 落地；Issue 编号在本计划各任务内引用）。

---

## Global Constraints

- **三条铁律**：测试基线只增不减（当前 **450** 绿）；同种子 byte-identical 复放；`rngCounter` 只有 pool/settle/settleExam/ambient 四个合法入口——本波**一律不碰引擎、不碰 rngCounter**。
- **呈现层零副作用**：新增代码只读 `state`/`schedule`/`intel` 等，零写 `state`、零抽样。
- **ES5 上限**：`var`、`function`、字符串拼接、`forEach`/`indexOf`；禁 `let/const/=>`/模板串/`Array.prototype.find`/计算属性键（`js/ui.js` 现有风格）。
- **合成器动画钉**：任何 `@keyframes` 内不得出现 `filter/box-shadow/width/height/top/left/right/bottom/margin/padding`（`tests/styles.test.js:43-65`）。`filter` 只可作**静态规则**（如 `.scene-bg`），禁入关键帧。
- **无 innerHTML**：一律 `el()`/`clear()`/`appendChild`（`tests/styles.test.js:36-38`）。
- **url() 仅仓库相对落 assets/img/**：新样式表规则禁协议外链、禁 `@import`（`tests/styles.test.js:26-34`）。
- **DOM 契约只增不减**：现有 ui-smoke 钉依赖的 class（`.timetable/.loc-modal/.notebook/.scene/.tier-num/.settle-flash` 等）与开合行为不得改名或删除；重构只改内部实现。
- **测试断言变更须具名**：任何反转/强化必须在提交信息里点名原因，禁静默削弱。
- **笼子**：本地分支 `feat/p3c-night`，小提交，**不 push / 不 merge / 不开 PR / 不动 main**。
- **文件命名**：所有面向玩家的可见文案中文；引擎键英文契约不变。

---

## 范围裁定（睡前请扫一眼；醒来可据此回退任何一条）

这份「大重构」我按**风险分级**划四波，全部是**代码波**（不依赖美术/音频素材，能整夜自主跑）：

- **Wave A — Design Token 收口 + 安全区**（Issue 05/07/08/09/10）：补非色 token 标度、抽 `.card`、z-index 分层、`env(safe-area-inset-*)` 避让、`.loc-modal` backdrop-filter 收进精确指针媒体查询。这是所有后续波的地基。
- **Wave B — 转场 + 数值反馈层**（Issue 03/04/06）：相位切换淡入 `.x-fade`、档位数值 punch、按钮四态。只动 CSS + `render()/renderTiers()` 差分标记，零写 state。
- **Wave C — 音频深模块缝**（Issue 01，维度五从 0→有缝）：新建 `js/audio.js` 深模块 + ui 钩子（全缺席守卫），素材表键钉死、值留空→当前完全静默。
- **Wave D — 浮层统一缝 + 舞台景深 + 微交互**（Issue 02/11/12 + Phase-2 item 5）：`openOverlay(kind)` 内部抽取（不改 class 契约）、`.scene-bg` 暗角景深、打字机标点停顿、结算浮条正负上色。

**我替你裁掉、不做的事**（需素材或需你审美拍板，醒来再定）：
- 音频**素材管线完整版**（crossfade/映射表）——只落缝，不配音效文件。
- 立绘**表情差分全套 + sprite-in 登场缓动**——需正式立绘素材（P5 债）。
- 粒子/环境特效层、LUT 色彩分级——审美向，属「画面风格」非「结构缺陷」，不进大重构。

---

## File Structure

| 文件 | 职责 | 本波动作 |
| :-- | :-- | :-- |
| `styles/base.css` | 重置 + `:root` token + 主题变量 | 补非色 token 标度（fs/sp/r/sh/z） |
| `styles/ui.css` | 组件样式 | 魔数迁移到 token、抽 `.card`、加 `.x-fade`/`.stage-vignette`/按钮态/punch |
| `js/ui.js` | 薄渲染层 | 加暗角节点、相位差分 fade、tier 差分 punch、音频钩子（守卫）、`openOverlay` 内部缝、结算上色 |
| `js/audio.js` | **新建**：音频深模块 | `Game.audio = {sfx,bgm,bgs,mute,SFX}` |
| `js/dialogue.js` | 打字机内核 | `tick()` 加句读停顿（纯内核、零 DOM） |
| `index.html` | 加载契约 | `js/audio.js` 插在 `js/ui.js` 之前 |
| `tests/styles.test.js` | CSS 静态契约 | 加 z-index token 钉、safe-area 钉、按钮四态钉 |
| `tests/audio.test.js` | **新建**：音频缝钉 | 缺席守卫、接口齐全、无素材静默、零 rng |
| `tests/ui-smoke.test.js` | ui 行为钉 | 加 fade/punch/暗角/结算上色/overlay 钉（只增） |
| `tests/dialogue.test.js` | 打字机钉 | 加标点停顿钉 |

---

## Wave A — Design Token 收口 + 安全区避让（地基）

### Task A1: 在 `base.css` 补非色 token 标度

**Files:**
- Modify: `styles/base.css:14-35`（`:root` 块内追加）

**Interfaces:**
- Consumes: 无
- Produces: `--fs-xs/sm/md/lg/xl`、`--sp-1..5`、`--r-sm/md/lg/pill`、`--sh-1/sh-2`、`--z-bg/fx/sprite/light/hud/advice/panel/modal/toast`（供 A2/A3/A4 引用）

- [ ] **Step 1: 在 `:root`（`styles/base.css`）颜色 token 之后追加非色 token 标度**

```css
  /* P3e Wave A：非色 Design Token 标度（Issue 05 偿还 U3 债——字号/间距/圆角/阴影/z 入 token） */
  --fs-xs: .72rem; --fs-sm: .86rem; --fs-md: 1rem; --fs-lg: 1.25rem; --fs-xl: 1.7rem;
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 24px;
  --r-sm: 8px; --r-md: 12px; --r-lg: 16px; --r-pill: 999px;
  --sh-1: 0 2px 6px rgba(20, 30, 44, .16); --sh-2: 0 10px 28px rgba(20, 30, 44, .22);
  --z-bg: 0; --z-fx: 5; --z-sprite: 10; --z-light: 15; --z-hud: 30;
  --z-advice: 35; --z-guide: 40; --z-panel: 45; --z-modal: 46; --z-toast: 60;
```

- [ ] **Step 2: 跑测试确认无回归（token 只定义不引用，纯增量）**

Run: `node tests/run.js`
Expected: `450 passed, 0 failed`

- [ ] **Step 3: 提交**

```bash
git add styles/base.css
git commit -m "feat(P3e-A): base.css 补非色 Design Token 标度(fs/sp/r/sh/z)——Issue 05 偿 U3 债地基"
```

### Task A2: `ui.css` 顶层 z-index 魔数迁 token + 静态钉

**Files:**
- Modify: `styles/ui.css:164,166,177,225,305,312,381,401`（各处 `z-index:` 数字）
- Test: `tests/styles.test.js`

**Interfaces:**
- Consumes: A1 的 `--z-*`
- Produces: `ui.css` 顶层组件不再有裸写大 z-index

- [ ] **Step 1: 写失败钉——顶层 z-index 裸写数字须走 token**

在 `tests/styles.test.js`（`module.exports` 之前）追加：

```js
test('styles: 顶层 z-index 走 --z-* token（Issue 07，组件内相对层 0-3 豁免）', () => {
  const css = read('styles/ui.css');
  // 抓取所有 z-index 值；>3 的顶层值必须是 var(--z-...)，不得裸写魔数
  (css.match(/z-index:\s*([^;}]+)/g) || []).forEach(m => {
    const v = m.replace(/z-index:\s*/, '').trim();
    const num = parseFloat(v);
    if (!(num > 3)) return;                 // 组件内相对层 0..3 豁免
    assert.ok(v.indexOf('var(--z-') === 0, '顶层 z-index 须走 --z-* token，实得：' + v);
  });
});
```

- [ ] **Step 2: 跑测试确认它失败（当前有裸写 40/42/43/30/35/46/45/45）**

Run: `node tests/run.js`
Expected: FAIL — `顶层 z-index 须走 --z-* token，实得：40`

- [ ] **Step 3: 逐处替换裸写 z-index 为 token**

`styles/ui.css` 内：`.tutorial z-index:40`→`var(--z-guide)`；`.tut-hi z-index:42`→`var(--z-guide)`（同层，靠伪元素叠）；`.tut-bubble z-index:43`→`var(--z-guide)`；`.hud z-index:30`→`var(--z-hud)`；`.settle-flash z-index:35`→`var(--z-advice)`；`.loc-modal z-index:46`→`var(--z-modal)`；`.timetable z-index:45`→`var(--z-panel)`；`.notebook z-index:45`→`var(--z-panel)`。

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `451 passed, 0 failed`（+1 新钉）

- [ ] **Step 5: 提交**

```bash
git add styles/ui.css tests/styles.test.js
git commit -m "feat(P3e-A): ui.css 顶层 z-index 魔数全量迁 --z-* token + 静态防回归钉(Issue 07)"
```

### Task A3: `#app`/`settle-flash` 加 safe-area 避让

**Files:**
- Modify: `styles/ui.css:2`（`#app padding`）、`styles/ui.css:304-305`（`.settle-flash bottom`）
- Test: `tests/styles.test.js`

**Interfaces:**
- Consumes: 无（`env()` 是 CSS 内建）
- Produces: 异形屏内容不被圆角/Home 条遮挡

- [ ] **Step 1: 写失败钉——声明了 viewport-fit=cover 就必须有 env(safe-area-inset**

```js
test('styles: viewport-fit=cover 须配套 env(safe-area-inset-*) 避让(Issue 08)', () => {
  const html = read('index.html');
  if (html.indexOf('viewport-fit=cover') < 0) return;   // 未声明 cover 则本钉 N/A
  const css = read('styles/ui.css');
  assert.ok(css.indexOf('env(safe-area-inset-') >= 0,
    '声明 viewport-fit=cover 却全库零 safe-area 避让');
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `声明 viewport-fit=cover 却全库零 safe-area 避让`

- [ ] **Step 3: `#app` padding 与 `.settle-flash` bottom 加 env 计算**

`styles/ui.css:2`：`padding: 12px;` → `padding: calc(12px + env(safe-area-inset-top)) calc(12px + env(safe-area-inset-right)) calc(12px + env(safe-area-inset-bottom)) calc(12px + env(safe-area-inset-left));`

`styles/ui.css:305`：`bottom: 78px;` → `bottom: calc(78px + env(safe-area-inset-bottom));`

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `452 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add styles/ui.css tests/styles.test.js
git commit -m "feat(P3e-A): #app/settle-flash 补 env(safe-area-inset-*) 异形屏避让(Issue 08)"
```

### Task A4: 抽公共 `.card` 底板 + `.loc-modal` backdrop-filter 收进精确指针媒体查询

**Files:**
- Modify: `styles/ui.css:206-212`（`.title-card`）、`313-317`（`.loc-modal`/`.loc-card`）、`409-410`（`.nb-sec`）、新增 `.card`
- Test: `tests/styles.test.js`

**Interfaces:**
- Consumes: A1 的 `--r-*/--sh-*`
- Produces: `.card` 基类；`.loc-modal` 的 `backdrop-filter` 仅桌面生效

- [ ] **Step 1: 写失败钉——`.loc-modal` 基础规则不得含 backdrop-filter（须收进 media query，对齐 title-card U2 纪律）**

```js
test('styles: backdrop-filter 只允许出现在 @media (hover:hover) 内(Issue 10/U2 纪律)', () => {
  const css = read('styles/ui.css');
  // 逐个 @media 块外的裸 backdrop-filter 声明即违规
  const blocks = css.split('@media');
  const base = blocks[0];                         // 第一个 @media 之前的基础区
  assert.ok(base.indexOf('backdrop-filter') < 0,
    '基础规则区不得出现 backdrop-filter（手机 GPU 逐帧重高斯），须收进 hover:hover 媒体查询');
});
```

- [ ] **Step 2: 跑测试确认失败（`.loc-modal` 基础规则含 backdrop-filter:blur(3px)）**

Run: `node tests/run.js`
Expected: FAIL — `基础规则区不得出现 backdrop-filter`

- [ ] **Step 3: 把 `.loc-modal` 的 backdrop-filter 移入媒体查询 + 加 `.card` 基类**

`styles/ui.css:312-313`：`.loc-modal { ... background: rgba(20, 30, 44, .5); backdrop-filter: blur(3px); }` → 删基础规则里的 `backdrop-filter`，在其后追加：

```css
@media (hover: hover) and (pointer: fine) { .loc-modal { backdrop-filter: blur(3px); } }
```

`:root` 引用就绪后，新增底板基类（放在 `.off` 之后）：

```css
/* P3e-A Issue 05：统一卡片底板，各卡只覆写差异（去重复圆角阴影） */
.card { border-radius: var(--r-lg); box-shadow: var(--sh-2); background: var(--panel); }
```

`loc-card`/`nb-sec` 保留各自差异（如 `.nb-sec` 浅阴影），但 `border-radius`/`box-shadow` 可改引 token。

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `453 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add styles/ui.css tests/styles.test.js
git commit -m "feat(P3e-A): 抽 .card 底板 + .loc-modal backdrop-filter 收进精确指针媒体查询(Issue 05/10)"
```

---

## Wave B — 转场 + 数值反馈 + 按钮态（治「闪屏 PPT」）

### Task B1: 按钮四态（hover/active/focus-visible）

**Files:**
- Modify: `styles/ui.css:76-85`（基础 `button` 块后追加）

**Interfaces:**
- Consumes: `--accent/--panel/--fg/--bg`
- Produces: 全站按钮派生类自动继承四态

- [ ] **Step 1: 写失败钉——ui.css 须存在 `button:active`（此前全库零 :active）**

```js
test('styles: 按钮四态在场——hover/active/focus-visible(Issue 06)', () => {
  const css = read('styles/ui.css');
  assert.ok(/button:hover/.test(css), '缺 button:hover');
  assert.ok(/button:active/.test(css), '缺 button:active');
  assert.ok(/button:focus-visible/.test(css), '缺 button:focus-visible');
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `缺 button:active`

- [ ] **Step 3: 追加按钮四态（:active 用 transform，非改 shadow）**

在 `styles/ui.css:81`（`button:disabled` 行）之后追加：

```css
button:hover { border-color: var(--accent); background: var(--panel); }
button:active { transform: translateY(1px) scale(.98); }
button:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
button:disabled:hover { border-color: var(--off); background: var(--panel-2); }
```

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `454 passed, 0 failed`

- [ ] **Step 5: 提交**

```bash
git add styles/ui.css tests/styles.test.js
git commit -m "feat(P3e-B): 全站按钮补 hover/active/focus-visible 四态(Issue 06)"
```

### Task B2: 相位切换淡入转场 `.x-fade`

**Files:**
- Modify: `js/ui.js:1089-1123`（`render()`）、`js/ui.js:~80`（mount 域加 `lastPhase`）、`styles/ui.css`
- Test: `tests/ui-smoke.test.js`

**Interfaces:**
- Consumes: `render()` 现有 `phase` 变量
- Produces: 相位变化时对可见容器挂一次性 `.x-fade`（假 DOM 无计时器，靠类名差分可测）

- [ ] **Step 1: 写失败钉——plan→scene 相位切换后 `panelScene` 类名含 `x-fade`**

```js
test('ui: 相位切换挂一次性 x-fade 淡入类(Issue 03 去硬切)', () => {
  // mount 于 plan 相 → 触发进 scene → 断 panelScene className 含 x-fade
  // 用现有 c.Game.ui.__test.renderSceneFor 或 doStep 进场景路径
  const { c } = mountUI();
  const app = c.document.getElementById('app');
  c.Game.ui.render();                                 // 稳定基线
  // 找一个可进入的场景事件推进到 scene 相：
  c.Game.ui.__test.renderSceneFor(sampleScene(c));   // 若有现成 fixture 复用
  const scene = app.descendants().find(n => n.className && n.className.indexOf('scene') >= 0);
  assert.ok(scene.className.indexOf('x-fade') >= 0,
    '切到 scene 相后容器应带 x-fade 淡入类，实得：' + scene.className);
});
```

（若现成 fixture 不足，此钉退化为「源面」钉：`assert.ok(read('js/ui.js').indexOf('x-fade') >= 0)` + CSS 关键帧在场。实现者按 ui-smoke 既有装配择一，不得留空。）

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `切到 scene 相后容器应带 x-fade 淡入类`

- [ ] **Step 3: mount 域加差分变量 + render() 挂一次性类**

`js/ui.js` mount 闭包内、`render` 定义之前加：`var lastPhase = phase;`

`js/ui.js:1122`（`renderDev(); renderBacklog(); renderTutorial();` 之前）插入：

```js
      if (phase !== lastPhase) {
        var host = (phase === 'scene') ? panelScene : panelActs;
        host.className = host.className.replace(' x-fade', '') + ' x-fade';
        lastPhase = phase;
      }
```

- [ ] **Step 4: 加 CSS 关键帧（只动 opacity，合成器合规）**

`styles/ui.css` 追加：

```css
@keyframes panel-fade { from { opacity: 0; } to { opacity: 1; } }
.x-fade { animation: panel-fade .28s ease; }
@media (prefers-reduced-motion: reduce) { .x-fade { animation: none; } }
```

- [ ] **Step 5: 跑测试确认通过 + byte-stable 复放自验**

Run: `node tests/run.js`
Expected: `455 passed, 0 failed`；复放钉仍全绿（`x-fade` 是呈现类，不落 state、不烧 rng）。

- [ ] **Step 6: 提交**

```bash
git add js/ui.js styles/ui.css tests/ui-smoke.test.js
git commit -m "feat(P3e-B): 相位切换 display:none 硬切改 .x-fade 一次性淡入(Issue 03)"
```

### Task B3: 档位数值 punch-scale 弹跳

**Files:**
- Modify: `js/ui.js:336-362`（`tierNode`/`renderTiers`）、`styles/ui.css:342-346`
- Test: `tests/ui-smoke.test.js`

**Interfaces:**
- Consumes: `renderTiers()` 现有 `tierNode(key,glyphCls,n,stateCls,valText)`
- Produces: 值变化时 `.tier-num` 带 `punch` 类

- [ ] **Step 1: 写失败钉——money 值变化后 `.tier-num` 类名含 punch**

```js
test('ui: 档位数值变化时 .tier-num 挂 punch 弹跳类(Issue 04)', () => {
  const { c, api } = mountUI();
  api.state.resources.money = 1234;
  c.Game.ui.render();                                  // 首挂记录 prevTier
  api.state.resources.money = 999;
  c.Game.ui.render();                                  // 差分触发 punch
  const app = c.document.getElementById('app');
  const nums = app.descendants().filter(n => n.className && /tier-num/.test(n.className));
  assert.ok(nums.some(n => n.className.indexOf('punch') >= 0), '数值变化后应有一个 tier-num 带 punch');
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `数值变化后应有一个 tier-num 带 punch`

- [ ] **Step 3: renderTiers 加差分记录 + tierNode 打 punch 标记**

`js/ui.js` mount 域（`renderTiers` 外）加 `var prevTier = {};`。
`js/ui.js:336` `tierNode` 内，把：

```js
      t.appendChild(el('span', 'tier-num', valText));
```

改为：

```js
      var changed = (prevTier[key] !== undefined && prevTier[key] !== valText);
      prevTier[key] = valText;
      t.appendChild(el('span', 'tier-num' + (changed ? ' punch' : ''), valText));
```

- [ ] **Step 4: 加 CSS 关键帧（只动 transform）+ inline-block（transform 需）**

`styles/ui.css:343` 附近追加：

```css
@keyframes num-punch { 0% { transform: scale(1); } 40% { transform: scale(1.28); } 100% { transform: scale(1); } }
.tier-num { display: inline-block; }
.tier-num.punch { animation: num-punch .4s ease; }
@media (prefers-reduced-motion: reduce) { .tier-num.punch { animation: none; } }
```

- [ ] **Step 5: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `456 passed, 0 failed`

- [ ] **Step 6: 提交**

```bash
git add js/ui.js styles/ui.css tests/ui-smoke.test.js
git commit -m "feat(P3e-B): 档位数值变化加 .tier-num punch-scale 到账弹跳(Issue 04)"
```

---

## Wave C — 音频深模块缝（维度五 0→有缝）

### Task C1: 新建 `js/audio.js` 深模块（缺席即全静默）

**Files:**
- Create: `js/audio.js`
- Modify: `index.html:55-56`（`js/audio.js` 插在 `js/main.js` 前、任何 ui 依赖前；实际放 `js/ui.js` 之前即可）
- Test: `tests/audio.test.js`

**Interfaces:**
- Consumes: `root.AudioContext`（可能不存在）
- Produces: `Game.audio.sfx(name)`、`Game.audio.bgm(id,opts)`、`Game.audio.bgs(id,opts)`、`Game.audio.mute(flag)`、`Game.audio.SFX`

- [ ] **Step 1: 写失败钉（新建 `tests/audio.test.js`）**

```js
'use strict';
const assert = require('node:assert');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }

test('audio: Game.audio 接口齐全，无素材时 sfx/bgm/bgs 全静默不抛', () => {
  const c = H.createContext(['js/audio.js']);       // 用 harness 现有注入方式
  const a = c.Game.audio;
  assert.ok(a && typeof a.sfx === 'function' && typeof a.bgm === 'function'
    && typeof a.bgs === 'function' && typeof a.mute === 'function', '接口不全');
  assert.doesNotThrow(() => a.sfx('click'));         // 空表 → 静默
  assert.doesNotThrow(() => a.bgm('x'));
  assert.doesNotThrow(() => a.bgs('y'));
});

test('audio: 缺席守卫——模块不存在时调用方走空函数不破（源面：ui.js 用 Game.audio 前须判存在）', () => {
  const ui = require('node:fs').readFileSync(H.ROOT + '/js/ui.js', 'utf8');
  (ui.match(/Game\.audio\.\w+/g) || []).forEach(() => {}); // 存在即需被守卫
  // 每个 audio 调用点须被 if(...Game.audio) 或 root.Game.audio 守卫包裹
  ui.split('\n').forEach((ln, i) => {
    if (/(Game|root)\.audio\.(sfx|bgm|bgs|mute)\(/.test(ln) && /[^.]\bgame|[^.]/i.test('')) {}
    if (/\baudio\.(sfx|bgm|bgs|mute)\(/.test(ln)) {
      const ctx = ui.split('\n').slice(Math.max(0, i - 2), i + 1).join('\n');
      assert.ok(/Game\.audio/.test(ctx) && /if\s*\(/.test(ctx),
        'audio 调用第 ' + (i + 1) + ' 行未被存在性守卫包裹：' + ln.trim());
    }
  });
});

module.exports = { cases };
```

- [ ] **Step 2: 跑测试确认失败（`js/audio.js` 不存在）**

Run: `node tests/run.js`
Expected: FAIL — `Cannot find module` 或 `Game.audio` undefined

- [ ] **Step 3: 写 `js/audio.js`（ES5 IIFE，全 try/catch 静默）**

```js
// js/audio.js — 音频深模块：素材缺位/无 AudioContext 时一律静默空实现，
// 绝不影响 byte-stable 复放与假 DOM 测试（零写 state、零 rngCounter、零 DOM）。
(function (root) {
  'use strict';
  var G = root.Game = root.Game || {};
  var SFX = { click: '', select: '', settle: '', page: '' };   // 键先钉死，值待素材
  var muted = false, curBgm = null, curBgs = null;
  function ac() {
    if (!root.AudioContext && !root.webkitAudioContext) return null;
    try { return new (root.AudioContext || root.webkitAudioContext)(); }
    catch (e) { return null; }
  }
  function sfx(name) {
    if (muted) return;
    var src = SFX[name];
    if (!src) return;                                    // 素材未配 → 完全静默
    try {
      if (root.Audio) { var el = new root.Audio(src); el.volume = 0.5; el.play(); }
    } catch (e) {}
  }
  function bgm(id, opts) { if (muted) { curBgm = null; return; } curBgm = id || null; }
  function bgs(id, opts) { curBgs = id || null; }
  function mute(flag) { muted = !!flag; }
  G.audio = { sfx: sfx, bgm: bgm, bgs: bgs, mute: mute, SFX: SFX };
})(typeof window !== 'undefined' ? window : globalThis);
```

`index.html`：`<script src="js/audio.js"></script>` 插到 `<script src="js/ui.js"></script>` **之前**（引擎段之后、ui 之前，注释标「音频缝，缺席守卫包裹」）。

- [ ] **Step 4: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `457 passed, 0 failed`（+2 audio 钉；audio.test 需 harness 支持单文件注入——若 harness 只载全量则两钉合并为接口齐全一条，实现者按 harness 实际 API 调整，不留空断言）

- [ ] **Step 5: 提交**

```bash
git add js/audio.js index.html tests/audio.test.js
git commit -m "feat(P3e-C): 新建 js/audio.js 音频深模块缝(缺席即静默)+ 接口钉(Issue 01)"
```

### Task C2: ui.js 埋音频钩子（全部存在性守卫）

**Files:**
- Modify: `js/ui.js:106-108`（`btn`）、`255`（`choose` 首行）、`283`（`buildFlash` 末）、`185`（`paintStage`）
- Test: `tests/audio.test.js`（守卫钉已在 C1）

**Interfaces:**
- Consumes: `Game.audio`（可能 undefined）
- Produces: 点击/选项/结算/换景各触发一次 sfx/bgm（当前空表=静默）

- [ ] **Step 1: `btn()` 点击回调外包一层 click 钩子**

`js/ui.js:107-108`：

```js
    function btn(cls, text, fn) {
      var b = el('button', cls, text); b.type = 'button';
      b.addEventListener('click', function (e) {
        if (G.audio) G.audio.sfx('click');
        fn(e);
      });
      return b;
    }
```

- [ ] **Step 2: `choose()` 首部加 select、`buildFlash()` 末加 settle、`paintStage()` 加 bgm**

`js/ui.js:256`（`choose` 首行 `var ch = ev.choices[i];` 之前）：`if (G.audio) G.audio.sfx('select');`
`js/ui.js:297`（`buildFlash` `settleFlash = ...` 之后）：`if (G.audio) G.audio.sfx('settle');`
`js/ui.js:187`（`paintStage` 设完 `sceneBg` 之后）：`if (G.audio) G.audio.bgm(bg);`

- [ ] **Step 3: 跑测试确认全绿（守卫钉 + 复放钉 + ui-smoke 不因 btn 包装回归）**

Run: `node tests/run.js`
Expected: `457 passed, 0 failed`（`btn` 仍单入口点击，假 DOM click 计数不变）

- [ ] **Step 4: 浏览器实测——console 打点确认钩子被调、零报错、无声（SFX 值空属预期）**

（用 browser-use `evaluate_script` 覆盖 `Game.audio.sfx` 记录调用名，点按钮/推进/选课后确认记录到 click/select/settle，且无异常。）

- [ ] **Step 5: 提交**

```bash
git add js/ui.js
git commit -m "feat(P3e-C): ui.js 埋 audio 钩子(btn/choose/buildFlash/paintStage)全走存在性守卫(Issue 01)"
```

---

## Wave D — 浮层统一缝 + 舞台景深 + 微交互

### Task D1: 内部抽取 `openOverlay(kind)` 缝（不改 class 契约）

**Files:**
- Modify: `js/ui.js`（`tableOpen/locModalId/noteOpen` 三开合改走统一 toggle 辅助；tutBox 不动）
- Test: `tests/ui-smoke.test.js`

**Interfaces:**
- Consumes: 现有 `renderTimetable/renderLocModal/renderNotebook` + 三容器节点
- Produces: `overlayOpen(kind)` / `closeOverlays()` 内部辅助；**现有 `.timetable/.loc-modal/.notebook` class 与 `.off` 显隐行为完全不变**（现有 10+ 钉零改动仍绿）

- [ ] **Step 1: 写钉——同时只开一个浮层（开课表时笔记本须关；这是抽取后应保证的不变式）**

```js
test('ui: 浮层互斥——开 .timetable 时 .notebook 自动关(统一缝不变式)', () => {
  const { c } = mountUI();
  const app = c.document.getElementById('app');
  dom.findButton(app, '我的课表').click();
  dom.findButton(app, '笔记本').click();
  const nb = app.descendants().find(n => n.className === 'notebook');
  const tt = app.descendants().find(n => /timetable/.test(n.className || ''));
  assert.ok(nb && nb.className.indexOf('off') < 0, '笔记本应开');
  assert.ok(tt && /off/.test(tt.className), '课表应被互斥关闭');
});
```

- [ ] **Step 2: 跑测试确认失败（当前两浮层可同时开）**

Run: `node tests/run.js`
Expected: FAIL — `课表应被互斥关闭`

- [ ] **Step 3: 抽 `openOverlay(kind)` 互斥缝**

mount 域加：

```js
    var openKind = null;
    function openOverlay(kind) {                 // kind: 'table'|'note'|'loc'；互斥单开
      openKind = (openKind === kind) ? null : kind;
      tableOpen = openKind === 'table';
      noteOpen  = openKind === 'note';
      if (openKind !== 'loc') locModalId = null;
      render();
    }
```

三个设置条钮回调与地图地点点击改调 `openOverlay('table'|'note')`/`openOverlay('loc')`（loc 走 `locModalId=l.id` 后 `render()`，保持现钉）。`render()` 内 `renderTimetable/renderLocModal/renderNotebook` 的可见性判据据 `tableOpen/noteOpen/locModalId` 不变。

- [ ] **Step 4: 跑测试确认新钉过 + 旧 overlay 钉全绿**

Run: `node tests/run.js`
Expected: `458 passed, 0 failed`（W-A/W-E/V2 浮层旧钉不破）

- [ ] **Step 5: 提交**

```bash
git add js/ui.js tests/ui-smoke.test.js
git commit -m "refactor(P3e-D): 三浮层开合抽 openOverlay 互斥缝(class 契约不变,旧钉零改)"
```

### Task D2: 舞台暗角景深层

**Files:**
- Modify: `js/ui.js:121-123`（加 `sceneVignette` 节点）、`141-143`（装配）、`185-199`（paintStage 显隐）
- Test: `tests/ui-smoke.test.js`

**Interfaces:**
- Consumes: `panelScene` 现有三层
- Produces: `scene` 相多一层 `.stage-vignette`（静态叠层，`filter` 只在静态规则）

- [ ] **Step 1: 写钉——scene 相时 `stage-vignette` 去 off、非 scene 相带 off**

```js
test('ui: ADV 舞台暗角层随 scene 相显隐(Issue 02 景深分离)', () => {
  const { c } = mountUI();
  c.Game.ui.__test.renderSceneFor(sampleScene(c));
  const app = c.document.getElementById('app');
  const vg = app.descendants().find(n => /stage-vignette/.test(n.className || ''));
  assert.ok(vg && vg.className.indexOf('off') < 0, 'scene 相时暗角层应可见');
});
```

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `scene 相时暗角层应可见`（或找不到节点）

- [ ] **Step 3: 加节点 + 装配 + 显隐**

`js/ui.js:122`（`sceneVeil` 之后）：`var sceneVignette = el('div', 'stage-vignette off');`
`js/ui.js:141` 装配链：在 `boxChoices` 之前 `panelScene.appendChild(sceneVignette);`
`js/ui.js` `render()` 相位区（1106 附近）：`sceneVignette.className = 'stage-vignette' + (phase === 'scene' ? '' : ' off');`

- [ ] **Step 4: 加 CSS（filter 仅静态规则，禁入关键帧）**

`styles/ui.css` `.scene-veil`（236）之后：

```css
.stage-vignette { position: absolute; inset: 0; z-index: 1; pointer-events: none;
  box-shadow: inset 0 0 120px 30px rgba(10, 16, 26, .5);
  background: radial-gradient(120% 90% at 50% 42%, transparent 55%, rgba(10, 16, 26, .34) 100%); }
body.theme-dark .stage-vignette { box-shadow: inset 0 0 140px 40px rgba(6, 10, 18, .66); }
.scene-bg { filter: blur(1.5px) saturate(.96); }
body.theme-dark .scene-bg { filter: blur(1.5px) brightness(.55) saturate(.85); }
```

（注意：现有 `styles/ui.css:237` 已有 `body.theme-dark .scene-bg` 规则，本任务合并其 filter 值，勿重复声明冲突。）

- [ ] **Step 5: 跑测试确认通过（styles.test 关键帧钉须仍绿——`.stage-vignette` 无动画、`.scene-bg` 是静态 filter）**

Run: `node tests/run.js`
Expected: `459 passed, 0 failed`

- [ ] **Step 6: 提交**

```bash
git add js/ui.js styles/ui.css tests/ui-smoke.test.js
git commit -m "feat(P3e-D): ADV 舞台加 .stage-vignette 暗角 + .scene-bg 高斯景深分离(Issue 02)"
```

### Task D3: 打字机句读停顿

**Files:**
- Modify: `js/dialogue.js:18-23`（`tick`）
- Test: `tests/dialogue.test.js`

**Interfaces:**
- Consumes: `sess.speed`
- Produces: `tick()` 遇句读（，。！？、；）本 tick 不进字（停一拍），节奏非机械

- [ ] **Step 1: 写钉——句读处 tick 不推进 pos**

```js
test('dialogue: 句读处 tick 停顿一拍不推进(Issue 11)', () => {
  const c = H.createContext();                        // 复用现有装配
  c.Game.dialogue.start(['你好，世界'], { speed: 1 });
  c.Game.dialogue.tick();                             // 露 1 字 '你'
  c.Game.dialogue.tick();                             // 露 '好'
  assert.strictEqual(c.Game.dialogue.current().revealed, 2);
  c.Game.dialogue.tick();                             // 遇 '，' → 停顿,pos 不变
  assert.strictEqual(c.Game.dialogue.current().revealed, 2, '标点应停顿不推进');
});
```

- [ ] **Step 2: 跑测试确认失败（当前恒定 +speed 推进，第 4 次 tick pos=3）**

Run: `node tests/run.js`
Expected: FAIL — `标点应停顿不推进`（Expected 2 Actual 3）

- [ ] **Step 3: `tick()` 加句读判定**

`js/dialogue.js:18-23`：

```js
  var PAUSE = '，。！？、；：';
  function tick() {
    if (!sess || sess.instant || sess.finished) return current();
    var t = sess.lines[sess.li];
    if (sess.pos > 0 && PAUSE.indexOf(t.charAt(sess.pos - 1)) >= 0) return current();  // 刚吐完标点→停一拍
    sess.pos = Math.min(t.length, sess.pos + sess.speed);
    return current();
  }
```

- [ ] **Step 4: 跑测试确认通过 + 打字机既有钉不破**

Run: `node tests/run.js`
Expected: `460 passed, 0 failed`（dialogue.test 既有「tick 露 speed 字」两钉不含标点开头，仍绿；若既有钉撞句读则具名调整）

- [ ] **Step 5: 提交**

```bash
git add js/dialogue.js tests/dialogue.test.js
git commit -m "feat(P3e-D): 打字机句读停顿一拍,节奏去机械感(Issue 11)"
```

### Task D4: 结算浮条正负差分上色

**Files:**
- Modify: `js/ui.js:283-298`（`buildFlash`）、`styles/ui.css:308`（`.flash-line`）
- Test: `tests/ui-smoke.test.js`

**Interfaces:**
- Consumes: `buildFlash` 现有 `sgn()`
- Produces: 正差分 `flash-pos`（绿）、负差分 `flash-neg`（红）类，走 `--energy/--stress` token

- [ ] **Step 1: 写钉——含 `+` 的浮条行挂 flash-pos，含 `−` 的挂 flash-neg**

```js
test('ui: 结算浮条按符号上色(Issue 12)', () => {
  const { c, api } = mountUI();
  // 走一条产正负差分的结算路径(如自习 +精力或消费 −金钱)后读 flash-line class
  const app = c.document.getElementById('app');
  c.Game.ui.render();
  const lines = app.descendants().filter(n => /flash-line/.test(n.className || ''));
  assert.ok(lines.length > 0, '应存在结算浮条行');
  assert.ok(lines.every(n => /flash-pos|flash-neg/.test(n.className)), '浮条行须按 +/- 上色');
});
```

（若该装配不天然产浮条，退化为源面钉 + `buildFlash` 输出的行文本首字符判定逻辑单测；实现者择可验证者，不留空断言。）

- [ ] **Step 2: 跑测试确认失败**

Run: `node tests/run.js`
Expected: FAIL — `浮条行须按 +/- 上色`

- [ ] **Step 3: `buildFlash`/`render()` 浮条建线时按符号加类**

`js/ui.js:1117`（`render()` 浮条装配）：

```js
          settleFlash.forEach(function (t) {
            var sign = t.indexOf(' +') >= 0 || t.charAt(t.indexOf(' ') + 1) === '+' ? ' flash-pos'
                     : (t.indexOf('−') >= 0 ? ' flash-neg' : '');
            fl.appendChild(el('p', 'flash-line' + sign, t));
          });
```

- [ ] **Step 4: 加 CSS（token 上色，无动画不受关键帧钉约束）**

`styles/ui.css:308`（`.flash-line`）之后：

```css
.flash-line.flash-pos { color: var(--energy); }
.flash-line.flash-neg { color: var(--stress); }
body.theme-dark .flash-line.flash-pos { color: var(--energy); }
```

- [ ] **Step 5: 跑测试确认通过**

Run: `node tests/run.js`
Expected: `461 passed, 0 failed`

- [ ] **Step 6: 提交**

```bash
git add js/ui.js styles/ui.css tests/ui-smoke.test.js
git commit -m "feat(P3e-D): 结算浮条按正负差分上色(+绿/−红,复用 token)(Issue 12)"
```

---

## Final: 全波验收

- [ ] **V1: 全量测试 + byte-stable 复放**：`node tests/run.js` → 461 全绿（只增不减）；复放钉全绿（无引擎/rng 改动）。
- [ ] **V2: 真浏览器整局玩测**：browser-use 起 `file://`，cache-bust + `localStorage.clear()`，跳到期中/期末各相，肉眼三屏（标题/ADV/地图）+ 开三浮层互斥 + 触发 punch/fade/暗角/结算上色；`list_console_messages` 零错误。
- [ ] **V3: 关键帧合成器钉 + url 钉 + z-index 钉全绿**（`node tests/run.js` styles 段）。
- [ ] **V4: 台账**——把本波交付写进夜间报告，更新项目记忆；列出「我替你裁掉未做」的素材向项（音频管线完整版/立绘差分/粒子/LUT）供醒来裁。

---

## Self-Review 记录（写计划时自检）

1. **Spec coverage**：Issue 01→C1/C2；02→D2；03→B2；04→B3；05→A1/A4；06→B1；07→A2；08→A3；10→A4；11→D3；12→D4；Phase-2 item5(overlay 缝)→D1。全部结构性 Issue 有任务；issue 09(绝对像素)部分并入 A3 token 化，剩余 map-canvas min-width 属有意保留横滚兜底（不改）。素材向 Phase-2(音频完整版/立绘差分/粒子/LUT)按范围裁定**不在本大重构内**。
2. **Placeholder 扫描**：所有测试步骤含真实断言与期望值；两处「退化/择一」是明确的假 DOM 装配不确定下的**具名回退策略**，非 TBD——实现者必须落一个可验证断言。
3. **类型一致性**：`openOverlay(kind)`/`Game.audio.sfx(name)`/`prevTier[key]`/`.tier-num.punch`/`.stage-vignette`/`--z-*` 命名在各任务间一致；`sampleScene(c)`/`mountUI()`/`dom.findButton` 沿用 ui-smoke 既有 helper。
