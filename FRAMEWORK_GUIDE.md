# FRAMEWORK_GUIDE — 《大学生活模拟》成品框架填表手册

这份文档只回答一个问题：**要往这个游戏里加内容，我该改哪个文件、填哪一格。**
结论是：绝大多数情况下你只需要改 `data/` 下的表，不需要动 `js/` 一行代码。

- 运行方式：直接用浏览器打开仓库根目录的 `index.html`（零构建、零依赖、零服务器）。
- 回归方式：`node tests/run.js`（当前 731 钉全绿）。
- 静态查表方式：浏览器打开 `tools/checker.html`（数据体检台），`node tools/coverage.js`（事件可达性覆盖率）。
- **想抄现成的**：`data/samples/ext-content-sample.js` 是一份**真数据**的扩能范例——2 个示范角色（沈语/周姨）+ 3 个示范大学地点（蔷薇园/天文台/老巷糖水铺），含立绘差分绑定、专属剧情（带选项+逐句演出+配音键）、氛围碎片、4 段抵达旁白。它不在 `index.html` 的装载链里（`tests/sample-content.test.js` 有"不得偷偷上线"钉），但每个形状都被测试并进真引擎跑过 checker + 假 DOM 渲染 + 同种子复放，所以抄它不会抄到烂模板。文件头写了三种用法（抄 / 玩 / 测）。

---

## 1. 架构总览

### 1.1 三层与一条铁律

```
       ┌─────────────────────────────────────────────────────────────┐
       │  数据层  data/*.js + data/events/*.js                        │
       │  config · courses · locations(+locAssets) · locNarration     │
       │  activities · npcs(+npcAssets) · tutorial · endings · flags  │
       │  events/{scripted,social,main,ambient}                       │
       └───────────────┬─────────────────────────────────────────────┘
                       │ 只读（装载序保证 data 先于 js）
       ┌───────────────▼─────────────────────────────────────────────┐
       │  引擎层  js/：state clock rng schedule map economy fatigue    │
       │  activities enrollment exams effects events scenes dialogue  │
       │  rules social intel appointments save endings main           │
       │  → 纯演算：同 seed 输入 ⇒ 逐字节相同输出（复放铁律）           │
       └───────────────┬─────────────────────────────────────────────┘
                       │ state（纯 JSON）+ 只读查询
       ┌───────────────▼─────────────────────────────────────────────┐
       │  呈现层  js/ui.js + styles/*.css + assets/img/                │
       │  → 零写 state（唯一豁免：state.flags.ui.* 是玩家偏好，不是游戏事实）│
       └─────────────────────────────────────────────────────────────┘
```

**铁律（改代码前先背下来）**
1. **同种子逐字节复放**：任何随机都必须走 `seed + rngCounter` 派生。`rngCounter` 只允许四个合法入口：选课池抽样、出分微扰、氛围挑选、（内容侧）显式抽样。新增演算逻辑默认**不许碰 rng**。
2. **呈现层零写 state**：ui.js 需要记的"界面态"一律写成 mount 闭包变量（例：快进旗标、自动播放旗标、浮层互斥闸、地图视图），不要塞进 state。
3. **加字段不 bump 存档版本**：给 state 加新字段只改 `js/state.js` 的 `createInitialState`，读档时 `save.js` 的 sanitize 会按同 seed 深拷贝补默认；只有**改名/重构/删**这类语义变更才 bump `SAVE_VERSION` 并在 `G.save.MIGRATIONS` 登记一条纯函数。
4. **测试基线只增不减**：不许为了让新改动变绿而删断言或放宽断言，除非这次改动本来就是"故意改行为"并在提交信息里点名。

### 1.2 时间模型

一学期 = 18 周 × 7 天 × 4 段。四段名（代码里的 key ↔ 中文）：

| key | 中文 | 说明 |
|---|---|---|
| `morning` | 上午 | 课表主要时段 |
| `midday` | 下午 | 课表 + 自习 |
| `evening_class` | 晚上 | 晚课、社团、兼职 |
| `golden` | 夜间 | 自由黄金段（历史上被"侵占"的段），熬夜行为发生在这里 |

推进链条：`main.step(state)` → `settle`（本段结算：上课 or 执行 `pendingAction` or 空置）→ `appointments.onSettle` → `clock.advance` → 跨日/跨周账目（`economy.tickDay/tickWeek`、过夜精力恢复、`effects.tickStatuses`、应激判定、`fatigue.tickWeek`）→ 周终治理（`events.onWeekEnd`、`intel.onWeekEnd`、早定局闸、自动存档）→ `exams.onStep` → `events.seedMainline` → 定局挂点。

### 1.3 模块地图（`js/` 全部 27 个文件）

| 文件 | 导出面 | 职责 |
|---|---|---|
| `state.js` | `Game.state.createInitialState(seed)` | 初始状态基线（所有字段的唯一真源；存档补默认照它） |
| `rng.js` | `Game.rng.create(uint32)` | 确定性伪随机（只被 seed+rngCounter 派生） |
| `clock.js` | `Game.clock` | 段/日/周游标、`SLOTS`、`slotName`、`totalSlots`、`WEEKS` |
| `content.js` | `Game.content.register/invalidate` | 数据索引缓存失效总线（各模块注册自己的 index 重置函数） |
| `schedule.js` | `Game.schedule` | 课表：`isOccupiedByCourse`、`attendCourse`、`weeklyClassSlots` |
| `map.js` | `Game.map` | 地点：`byId/isOpen/isReachable/actionsAt/travelTime`（索引 `data.locations`） |
| `economy.js` | `Game.economy` | 日/周账目、**期望度乘子 `expectMult(state)`（导出，UI 读它算折扣）**；周漂移是内部函数，挂在 `tickWeek` 尾 |
| `fatigue.js` | `Game.fatigue` | 疲劳周结算、`energyCap`（含状态 `mods.energyCap` 叠加） |
| `activities.js` | `Game.activities` | 行动：`byId/canDo/resolve`（含突击折半、熬夜/考前冲刺/恋爱脑状态生产者） |
| `enrollment.js` | `Game.enrollment` | 选课：抽池 `pool`、`settle`、学分 `creditsOf`、退课 |
| `exams.js` | `Game.exams` | 复习/突击/出分：`prepPct/cramInfo/settleExam/settlePending/failCount` |
| `effects.js` | `Game.effects` | 效果原子全集（`addResource/addStress/flag/addAttr/addAffection/addScore/queueEvent/revealNpc/endGame/addStatus/cureStatus`）+ `tickStatuses` + **`statusMods(state,key)`** |
| `skills.js` | `Game.skills` | 技能树缝：`award`（周结算发点）、`mods(state,key)`（已修节点求和，喂三个演算口）、`canTake`/`take`（门槛判定内部走 `rules.evalWhen`，不自造比较符）、`unlockedActions`（解锁行动） |
| `case.js` | `Game.case` | 剧本杀案件缝：`start`/`add`/`list`/`chapterOf`/`canAccuse`/`accuse`/`verdict`/`progress`（线索与指认全数据驱动，零 rng） |
| `events.js` | `Game.events` | 事件池 `pool`（4 桶拼接）、分层抽取 `pickFor`、兑现 `onSettle`、主线播种 `seedMainline`、`extends` 深合并 |
| `scenes.js` | `Game.scenes` | 事件→舞台数据的薄封装、选项 `when` 预筛、`applyChoice` |
| `dialogue.js` | `Game.dialogue` | 打字机（逐字/标点停顿/整句补全），纯呈现无 rng |
| `rules.js` | `Game.rules.evalWhen` | 事件/选项条件求值（`week/slot/location/flags/npc/attrs/prep/returnHour`） |
| `social.js` | `Game.social` | 好感五阶段推进（阈值来自 `data/npcs.js` 的 `stageThresholds`，关键事件 flag 双闸） |
| `intel.js` | `Game.intel` | 情报/传闻与 NPC 出没真相（`whereAt/belief/add`） |
| `appointments.js` | `Game.appointments` | 预约到点裁决（赴约/爽约的好感代价） |
| `save.js` | `Game.save` | 单键存档 + `sanitize` 防御 + `MIGRATIONS` 迁移缝 + quick 槽（快存/快读） |
| `tutorial.js` | `Game.tutorial` | 引导步状态机（localStorage 独立键，不入 state） |
| `endings.js` | `Game.endings` | 结局判定与认领（`dims/resolve/appliesTo`） |
| `main.js` | `Game.main` | 回合驱动总线：`settle/step/loop/runHeadless/runPersona` |
| `audio.js` | `Game.audio` | 音频缝（无素材/无 AudioContext 时全程静默不抛） |
| `ui.js` | `Game.ui` | 全部渲染 + 交互（键盘、快进、自动播放、浮层互斥、名牌、睡前手机…） |
| `checker.js` | `Game.checker` | **dev-only**（不进 `index.html`），静态校验数据表 |

数据装载序（`index.html`，测试清单同口径）：`data/config → courses → locations → locNarration → activities → npcs → case → skills → tutorial → events/scripted → events/social → events/main → events/ambient → events/case → endings`，随后才是全部 `js/`。`data/flags.js` 是 flag 注册表，只被 `tests/flags-registry.test.js` 消费。

---

## 2. 加一个人物（NPC）

改 **`data/npcs.js`**：往 `root.Game.data.npcs` 数组尾部追加一条。

```js
{
  id: 'npc_rookie',                 // 全局唯一，命名规范 npc_<小写名>
  name: '新同学',                   // 显示名（名牌、笔记本、地图徽章首字都取它）
  archetype: '示范',                // 人设标签（文本面用）
  source: 'academic',              // 'academic' 校内 / 'external' 校外
  romance: true,                    // 是否可进恋爱线
  bio: '一句无剧透简介（人物志常显）',
  story: '故事简介（剧透；人物志档案里阶段≥2 或 keyevt_3 才解锁）',
  portraits: { neutral: '…' },      // 设计期人设键（美术台账用，引擎不消费）
  schedule: {                       // 出没表：键 '<day 1-7>-<slot>'，值 [{loc, w}]
    '1-midday': [{ loc: 'lib', w: 6 }, { loc: 'gym', w: 4 }]
  },
  stageThresholds: { 1: 8, 2: 25, 3: 48, 4: 72 }   // 好感升到该阶段所需值
}
```

- `id / name` 被这些地方**自动**扫到，无需注册：`ui.js` 名牌与徽章、`social.js` 阶段表、`intel.js` 出没真相、`appointments.js` 赴约、`rules.js` 的 `when.npc` 条件。
- `schedule` 里的 `loc` 必须是 `data/locations.js` 已存在的地点 id，否则 `intel.add` 会拒收（这是故意的：坏数据不许静默变成幽灵出没）。
- 想让玩家真的能刷到 ta，还需要：① 至少一条事件（见 §4）；② `data/flags.js` 里登记该线要用到的 `keyevt_npc_rookie_3` 之类关键事件 flag（个人线 ≥3 阶段的双闸之一）。

## 3. 给一个人物接立绘与差分

改 **`data/npcs.js`** 尾部的 **`root.Game.data.npcAssets`** 表（这条表就是为"零改 js"准备的缝）：

```js
root.Game.data.npcAssets = {
  npc_rookie: {
    stem: 'p-rookie',                                   // 文件名词干
    moods: {                                            // 剧情表情 → 实际差分文件
      neutral: 'neutral', happy: 'happy',
      worried: 'worried', angry: 'angry'
    }
  }
};
```

- 拼出的路径固定为 `assets/img/portrait/<stem>-<moods[表情]>.png`；表情名由事件的 `scene.portrait` / `choices[].reply.portrait` 指定，缺省 `neutral`。
- 只有两张差分？把 `angry/worried` 都指到同一张即可；`moods` 里查不到的表情自动落 `neutral`。
- 表里完全没有这个 NPC ⇒ 舞台走"无立绘"分支（`.scene-portrait.off`），名牌和台词照演，不报错。
- 名牌配色 class 是 `spk-<npcId>`：想给新人单独配色，就在 `styles/base.css` 的 `:root` 与 `body.theme-dark` 各加一条 `--spk-*` 并在 `styles/ui.css` 写 `.spk-npc_rookie{…}`；不加则走旁白底色兜底。**注意**：新增说话者色必须过 WCAG AA ≥4.5（`tests/styles.test.js` 有对比钉，现有 5 条按 NPC 各钉一枚）。
- 老 3 个角色的 `NPC_PORTRAIT / NPC_MOODS` 内置表继续作为兜底存在，视觉与重构前逐字相同（`tests/data-driven-visual.test.js` 逐条对拍）。

## 4. 给一个人物写专属剧情

剧情 = 事件。按用途放进对应桶（四个数组，`events.js` 会自动拼接扫描）：

| 桶 | 文件 | 语义 |
|---|---|---|
| `Game.data.scripted` | `data/events/scripted.js` | 支线/地点小剧场（可重复或一次性） |
| `Game.data.eventsSocial` | `data/events/social.js` | NPC 个人线 + 40 张三幕卡（`arc()`，10×4，`npcGate` 阶段闸） |
| `Game.data.eventsMain` | `data/events/main.js` | 主线（`seedMainline` 每周必发排队） |
| `Game.data.ambient` | `data/events/ambient.js` | 氛围碎片 + 55 条地点 atom + 12 个校园节点（`amb()`/`fest()`，`cooldownDays`） |

一条事件的骨架：

```js
{
  id: 'rookie-001',                 // 全局唯一（checker 会查 dup-id）
  layer: 'scripted',               // 'scripted' | 'main' | 'ambient' | 'npc'
  source: 'academic',              // 分层抽取的倾斜位
  once: false,                     // true=一次性；或由 when.flags 里的 !key 实现
  weight: 3,                        // 同层权重（>0 整数）
  when: {                           // 全部可选；不写=任何时候可插播
    week: [3, 9],                   // 含端点
    slot: ['midday', 'golden'],
    location: ['lib'],
    flags: { 'saw_intro': true, 'npc_rookie_quit': false },   // 带 ! 前缀取反
    npc:   { npc_rookie: { stage: '>=2' } },                  // 也可 affection
    attrs: { stress: '>70' },
    prep:  { cs: '>=90' },
    returnHour: ['<=23']
  },
  scene: {
    bg: 'bg-lib',                   // 覆写地点默认背景（不写就用 locAssets/内置表）
    npc: 'npc_rookie',             // 具名说话者 ⇒ 上名牌 + 走差分
    portrait: 'happy',             // 表情名 ⇒ npcAssets 映射到实际文件
    lines: ['…', '…'],             // 纯字符串数组（旁白直接写字符串）
    cams: ['in', null, 'out'],     // 可选，与 lines **同下标**：逐句镜头推拉 'in'|'out'，缺项=不动
    voices: ['v-open', '', 'v-end'] // 可选，同下标：该句配音键（键须先登记进 config.AUDIO.voice）
  },
  choices: [
    { text: '帮她把笔记补完',
      when: { prep: { cs: '>=40' } },                  // 选项级预筛（不够就置灰并写明原因）
      reply: { lines: ['…'], portrait: 'worried' },    // reply 台词 2–5 行（scenes.js 有硬校验）
      effects: [                                       // 效果原子，见下表
        { addAffection: ['npc_rookie', 6] },
        { addStatus: 'st_love' },
        { setFlag: 'helped_rookie' },
        { addStress: 4 }
      ] }
  ],
  extends: 'rookie-000'             // 可选：深合并父事件（数组整体覆盖），用于换皮复用
}
```

效果原子（`js/effects.js` 是唯一实现处，全部原子的坏参数都在入口抛）：

| 原子 | 形如 | 落点 |
|---|---|---|
| `addResource` | `['money'\|'energy'\|'fatigue', ±n]` | money 钳 ≥0，energy 钳 [0, energyCap] |
| `addStress` | `±n` | 钳 [0,100] |
| `flag` / `setFlag` | `'name'` | 写 `state.flags`（要在 `data/flags.js` 登记） |
| `addAttr` / `setAttr` | `['academic'\|'network'\|'experience'\|'self'\|'selfreliance', n]` | 钳 `ATTR_CAP` |
| `addAffection` | `['npc_x', n]` | 钳 `AFFECTION_CAP`，并顺势推阶段 |
| `addScore` | `['courseId', 整数]` | 攒进 `courseGrades[cid].bonus`，出分时并入 |
| `queueEvent` | `'event-id'` | 入 `eventQueue`（注意：会改变抽取序，复放敏感） |
| `revealNpc` | `'npc_x'` | 标记"遇见过的关键人物" |
| `endGame` | `'reason'` | 中途定局，由同名 `cond.endReason` 结局认领 |
| `addStatus` / `cureStatus` | `'st_xxx'` | 正/负面即时状态卡（必须在 `config.STATUSES` 注册，未注册即抛） |
| `addClue` | `'cl-xxx'` | 记一条案件线索（id 须在 `data/case.js` 存在，未注册即抛）；幂等，重复获得不改写首次获得时点 |

写完剧情后的验收动作（按顺序）：`tools/checker.html` 全绿 → `node tools/coverage.js` 看这条线是否可达 → `node tests/run.js`。

### 4.1 逐句演出与配音（两张同下标数组，全部可选）

| 键 | 取值 | 效果 |
|---|---|---|
| `scene.cams` / `choices[].reply.cams` | `'in'` 推近 / `'out'` 拉远 / 其它（含 `null`、缺项、数组比台词短） | 该句换上来时，背景与立绘一起走一次 `scale` 过渡（0.3s，`--ease-cubic`）。`'out'` 只把人物推远，背景不缩（全幅底图缩了会露角）。`prefers-reduced-motion` 下自动归位。 |
| `scene.voices` / `choices[].reply.voices` | 配音键字符串（须先在 `config.AUDIO.voice` 登记）或 `''`/缺项 | 该句**换上来那一刻**播一次；设置条上的「重播本句」钮复的是**屏幕上这一句**的键，当前句没配音时钮隐藏（`.off`）。 |

两张表不填 ⇒ 画面与音频行为与接入前逐字一致（`tests/stage-cue.test.js` 有默认中性钉）。
写坏了会被 `tools/checker.html` 静态拦下（`js/checker.js` 廿三码里的两条）：`bad-cam-value`（`cams` 取值只认 `'in'`/`'out'`，拼错=静默不推拉）、`unregistered-voice`（`voices` 的键没在 `config.AUDIO.voice` 登记=静默丢声）。两者都是"运行期什么都不报"的静默洞，所以闸口放在体检台而不是浏览器。
**只有事件/选项的 `scene` 与 `reply` 认这两张表**：抵达旁白（`data/locNarration.js`）走同一台打字机但不带演出表，写了也不消费。
配音素材路径填在 `data/config.js`：

```js
AUDIO: { voice: {
  'v-open': 'assets/audio/voice/lin_open.mp3',   // 只写键→路径的映射，js 侧不认文件名
  'v-end':  'assets/audio/voice/lin_end.mp3'
} },
```
表里没有的键、值为空、浏览器静音策略拒绝、`Audio` 缺席 ⇒ 全部静默不抛（`js/audio.js` 软失败契约）。

## 5. 加一个大学地点

两格，都在数据面：

**① `data/locations.js`** —— 行为定义：

```js
root.Game.data.locations.push({
  id: 'rooftop', name: '天台', region: '教学区',
  campus: 'in',                    // 'in' 校内视图 / 'out' 城市视图（决定地图底图与出校门钮）
  travelSegmentsFromDorm: 1,       // 从宿舍出发需要几段移动（手动「去教室/前往」的移动成本）
  openSlots: ['golden','midday'],  // 允许的时段（决定 canDo/isReachable）
  unlockedActions: ['rest','social']   // 这里能干什么（行动 id，须在 data/activities.js 存在）
});
```
> 文件里有个 `loc(...)` 工厂与 `ALL` 常量，照现有行形制写更省事。

**② `data/locations.js` 尾部的 `locAssets` 表** —— 视觉绑定（这一步之前是必须改 `js/ui.js` 的，现在已经抽出来了）：

```js
root.Game.data.locAssets.rooftop = { bg: 'bg-rooftop', x: 44, y: 66 };
```
- `bg` = 图名键（引擎自己拼 `assets/img/bg/<bg>.png`；**不要**写路径或 `url()`）。
- `x/y` = 对应那张鸟瞰底图上的画布百分比坐标（药丸标签位置）。
- 都不填 ⇒ 走兜底（`bg-campus-gate` + `{x:5,y:90}`），地点照样能点、能进、能演。

**③（可选）美术资产**：把 `assets/img/bg/bg-rooftop.png` 放进去即可。地图徽章、地点详情弹窗、ADV 舞台三处同源，都读同一格 `bg`。
**④（可选）抵达旁白**：在 `data/locNarration.js` 补 `{ rooftop: { morning:[…4~6 句], midday:[…], evening_class:[…], golden:[…] } }`——去这个地点就会全屏演这段氛围旁白。该文件有"41 地点 × 4 时段齐全"的覆盖钉，新地点补一格即可（补了就要按该钉的口径同时补进测试清单）。
**⑤（可选）日常事件**：见 §6。

> 提醒：新增地点后 `tools/checker.html` 会查 `bad-location`（事件里引用了不存在的地点），这条能顺带验证你①②两格是否写全。
> 想直接抄：`data/samples/ext-content-sample.js` 里就写好了同一条顺序的真数据（地点定义 + `locAssets` + 抵达旁白 + 氛围碎片，含 `campus:'out'` 的校外地点示范）。

## 6. 给一个地点加专属日常事件（氛围碎片）

> 2026-10-29 起，ambient 新增两类条目：可重复的 `amb()`（带 `cooldownDays`，如 5–6 天）与
> 一次性校园节点 `fest()`（固定周窗、`once:true`、权重 20）。普通作息整局不再被 `mn-002`
> 重复占满；`events.js` 的 `eligible` 会读 `cooldownDays` 与 `state.eventCooldowns`，纯确定性、零 rng。
> NPC 三幕卡走 `data/events/social.js` 的 `arc(id,npc,portrait,loc,slot,week,gate,lines,choices,bg)`，
> 第 10 个参数可挂事件 CG（`assets/img/bg/cg-*.png`；`scene.bg` 直接写键，不写路径）。

氛围是最典型的"地点专属日常"，往 `data/events/ambient.js` 追加：

```js
{ id: 'amb-rooftop-golden', layer: 'ambient', source: 'none', once: false, weight: 2,
  when: { location: ['rooftop'], slot: ['golden'] },
  scene: { bg: 'bg-rooftop', lines: ['风把白天攒的热气吹散了。', '…'] } }
```

- `once: false` + 冷却表（`config.AMBIENT_COOLDOWN`、`AMBIENT_WEEK_CAP`、`SLOT_EVENT_MAX`）决定它多久能再出现一次；一次性碎片用 `once: true`。
- 氛围挑选走 `ambientPick` 这一条合法 rng 入口，**同 seed 仍可复放**；但要注意：往池里加条目会改变抽取结果，属于内容更新，不是引擎改动。
- 想按"时段×地点"演得更像 galgame：把文本写成 2–4 句，别放选项（氛围放选项会让玩家以为有分支权重）。

## 7. 加一张状态卡 / 调养成数值

**状态卡（即时正负面状态）**：`data/config.js` 的 `STATUSES` 表。

```js
st_sprint: { name: '考前冲刺', kind: 'buff', dur: 3, mods: { prepBonus: 10 } }
//   kind: 'buff' | 'debuff'  → HUD 徽章描边色；dur = 跨几个"日界"自动消退
//   mods 支持的键（就是引擎已接线的效应面）：
//     energyCap  → js/fatigue.js energyCap()：改精力上限
//     energy     → js/main.js 过夜恢复：改隔天回血量
//     prepBonus  → js/exams.js settleExam()：改出分
```
施加途径有两条：① 事件里写 `{addStatus:'st_sprint'}` 原子（内容侧，最常用）；② 引擎内置生产者：夜间自习→`st_late`、突击窗口内对目标课自习→`st_sprint`、社交时已有暧昧及以上对象→`st_love`、压力≥`STRESS_BURNOUT`→`st_burnout`。
想要**新效应**（比如"社团声望加成"）＝在 `mods` 里加一个新键，然后在对应演算点调 `G.effects.statusMods(state, '那个键')` 取数——这是唯一需要动 `js/` 的情形，而且只加一行。

**技能树（四条可解锁线）**：`data/skills.js`。这是总纲「课程学习与课外实践抽象为可解锁技能树」的落地面——学习/代码/运动/艺术四条 `lines`，每条若干 `nodes`（tier 递进、`prev` 指同线前置）。

```js
{ id: 'sk_study_1', line: 'study', tier: 1, name: '高效自习',
  note: '一句给玩家看的话',
  req: { attrs: { academic: '>=2' } },   // 必须是 rules.evalWhen 认得的 when 子集
  cost: 2,                               // 技能点
  mods: { prepBonus: 4 },                // 只允许三键 energyCap / energy / prepBonus
  unlockActions: ['tutor'] }             // 可选：修习后该行动不再受原生地点限制
- 技能点从哪来：每周结算时 `G.skills.award` 按「**本周有成长的属性维度数**」发 0–5 点（纯确定性、零 rng；`state.skills.anchor` 记上周快照，同 `expectAnchor` 口径）。
- 门槛写成 '>=2' 这种比较符字符串，判定单源归 `G.rules.evalWhen`；属性钳位在 `config.ATTR_CAP=[0,10]`，门槛务必落在这条带上（`tests/skills.test.js` 有「顶格五维 + 点数充裕 ⇒ 每枚节点都修得动」的可达性钉）。
- `mods` 三键的消费口：`fatigue.energyCap`（精力上限）、`main` 过夜恢复（`energy`）、`exams.settleExam`（`prepBonus`）——与状态卡 `config.STATUSES` 同一套词汇表；区别是状态卡会过期、技能不会。**想加新的效应键**仍属于要动 `js/` 的那一类：先在演算点接 `G.skills.mods(state,'新键')`，再往表里填。
- 无人修习 ⇒ mods 恒 0、解锁行动表恒空 ⇒ 同种子复放逐字节不变（`tests/skills.test.js` 的零扰动钉与末账 1684 钉）。
- 呈现面：设置条「技能」钮 → 技能树浮层（第五类可交互浮层，走 `openOverlay` 互斥单闸、闸内冻结推进）。门槛不满足时修习钮 disabled，并把 `canTake` 的 reasons 中文化透出（如「需学业≥2，现在 0」）——裁决在引擎，文案只换皮。

**养成数值**：`data/config.js` 全表可调（经济 `ALLOWANCE/MEAL_PER_DAY/FLEX_PER_WEEK`、精力 `ENERGY_BASE/NIGHT_ENERGY_RECOVER/ENERGY_CAP_DIVISOR`、考试 `EXAM_BASE_WEIGHT/FAIL_SCORE/CRAM_*`、压力→期望拉扯 `EXPECT_BASELINE/EXPECT_MID/EXPECT_LOW/EXPECT_MULT_*/EXPECT_DELTA_*/EXPECT_STRESS_GATE/STRESS_BURNOUT`、打字与播放 `TEXT_TICK_MS/AUTOPLAY_MS/DEFAULT_TEXT_SPEED`）。
改完必须跑 `node tests/run.js`，并用 `node tools/balance.js`（蒙特卡洛代测）复核经济；`tests/personas.test.js` 守的是段预算恒等式，`tests/main.test.js` 守末账（1684）。

**期望度（`state.expectation`）语义**：每周结算时按本周真实表现漂移（新增挂科 −6/枚、压力仍 >70 −4、学业维有增长 +5），跌破 `EXPECT_MID`/`EXPECT_LOW` 才削减发放周生活费（×0.85 / ×0.6）。基线 60 落中性带 ⇒ 乘子 1.0 ⇒ 默认经济账目与复放不破；可见面在"睡前手机"每日小结（水位 + 折扣 + 一条「家庭群」通知）。口径全文见 `docs/superpowers/specs/2026-10-17-polish-expectation-skillspec.md`。

## 7.5 写案件（剧本杀）内容

案件是独立内容层：`data/case.js` 定义 12 条线索 / 3 章 / 3 假设 / 3 收束 + 真相与收束文案；`data/events/case.js` 是发放线索的事件（`layer:'case'`，全部 `when.flags.case_started === true`）。玩家从手机「线索」页点「查看匿名帖」启动（`G.case.start` 写 `case_started` + 第一线索），之后事件按数组序补拿。

```js
{ id: 'cl-x', chapter: 'ch1', title: '…', text: '…',
  source: 'phone|post|loc|npc|record',
  links: ['npc_lin', 'lib', 'cl-y'], weight: 1 }

{ id: 'h-x', text: '…', needs: ['cl-a','cl-b'], min: 6,
  wrongCost: { npc: 'npc_lin', aff: -4 }, rightFlag: 'case_hit_x' }  // rightFlag 空 = 红鲱鱼
```

- `links` 是推理板连线端点（NPC / 地点 / 线索 id 三种）；写错会被 checker 的 `bad-case-ref` 拦下，别指望运行期报错。
- 每条线索必须**恰有一个**发放源：`start.clue` 或某个 `eventsCase` 的 `{addClue:'cl-x'}`；`node tools/coverage.js` 会报「未发放线索」。
- 发放事件的周窗尾部必须 ≥17（`case-content.test.js` 的 C15 钉）：手机里的启动按钮任何周都能点，窗太短会软锁。
- 假设：`needs` 必收集合、`min` 总线索数、`rightFlag` 非空者即真相、`wrongCost` 错指认只扣一次好感；收束写 flag，供图鉴/复盘，不在 `endings.matches` 里改五维判定。
- 事件层优先序：`queue` → `main/scripted` → `case` → `npc` → `ambient`；未启动案件时案件事件全部不合格 ⇒ 旧复放逐字节不变。

## 8. 表现层已经有的"手感件"（照现状用，不必重造）

| 需求 | 现成实现 |
|---|---|
| 打字机 + 标点停顿 + 点一句跳整句 | `dialogue.js` + ui.js（速度档在设置条，`state.flags.ui.speed`） |
| 长按 Ctrl 只跳**已读**、遇未读停 | ui.js `startPacer`/`skipHeld` + `state.readNodes` |
| 自动播放（独立节拍，遇选项必停） | ui.js `startAutoTimer`，周期 `config.AUTOPLAY_MS` |
| Backlog 历史回顾 | ui.js `.backlog`（`config.BACKLOG_MAX`） |
| 隐藏 UI 纯享截图 | 键盘 `H`（`body.ui-hidden`），终局也可用 |
| 立绘呼吸 / 进出场 EaseInOutCubic | `styles/ui.css`（`--ease-cubic`、`portrait-in`、`portrait-breathe`） |
| 逐句镜头推拉（情绪张力） | `scene.cams` / `reply.cams` → `.cam-in/.cam-out`（独立 `scale`，见 §4.1） |
| 单句配音 + 重播钩子 | `scene.voices` + 设置条「重播本句」钮；素材登记在 `config.AUDIO.voice` |
| 数值变动浮动飘字 + 跳动 | ui.js `statCard`（`.float-num`、`.punch`） |
| 快存 / 快读 | 设置条 Quick Menu，独立键 `ucls:save:v1:quick` |
| 说话者名牌与配色 | `.scene-name.spk-<id>` |
| 地点结算卡 / 睡前手机通知流 | ui.js（跨日弹、只读 `history`，零 rng 零写 state） |
| 技能树浮层（四条可解锁线 × 节点卡） | ui.js `renderSkills` + 设置条「技能」钮（`openOverlay('skill')`），数据在 `data/skills.js`（见 §7） |
| 计划仪表盘（资源卡 + 7×4 排程 + 预计推演） | 手机 →`计划`（或底栏「计划」）：8 张资源卡只读 state；计划槽只活 mount 闭包（`planSlot`），不入存档；预计值明确标「不含事件与状态修正」 |
| 排程执行（回合制批量推演） | `执行本段/今天/到事件`：唯一写 state 的路径＝既有的 `state.location` + `state.pendingAction` + `onAdvance()`；遇事件必停、选项永不由机器点；普通游玩仍手动走（只有点执行才自动移动） |
| 设置收口 | 底栏只留 手机/计划/设置；速度/快存/快读/自动/重播/backlog/课表/笔记本/技能/引导/开发者全在设置页（原按钮实例原 handler，单闸互斥） |
| 按钮贴图 | `assets/img/ui/btn-paper.png` 全站按钮纸纹底（`background-blend-mode: multiply`，深色主题自动变暗）；11 枚宫格图标 `icon-<page>.png`，缺失时隐藏 img、文字仍可读 |
| 主屏批量推进 | 底栏主钮旁 `推进一天` / `推进到事件`：只反复调用既有 `onAdvance()`，事件即停、选项不代点；一天停日界，到事件跨日（周内日结算自动收起，周界保留） |
| 今日提醒卡 | 主屏 `.today-card`：今天剩余课程 / 今日待赴约 / 考试周 / 线索可指认；只读 state，零 rng |
| 计划留存 / 套用上周 | 计划仍只活 mount 闭包；本机 `ucls:plan` 按 seed+周留存（最近 4 周），计划页「套用上周 / 清空本周」；零写 state |
| 地图搜索 / 最近去过 | `.map-tools`（地图外常驻）：按名称/区域过滤当前视图药丸；`ucls:recent` 最近 5 个地点，点 pill 手动前往 |
| 手机壳（10 个二级窗口） | ui.js `renderPhoneShell` + `phonePage`（学业/线索/课表/笔记本/技能/关系/日程/结局/账本/帮助），同一把 `openOverlay` 单闸 |
| 线索墙 / 推理板 | ui.js `renderCasePage`：线索卡、锁定卡不泄密、SVG 连线、章进度、指认/收束/复盘；数据在 `data/case.js` |
| 人物志档案 | 关系页每张卡的「档案」：`bio` 常显、`story` 按阶段/keyevt 解锁（未解锁只给方向，防开局剧透）；文案源 `docs/NPC人物与故事线-2026-10-23.md` |
| 关系 / 日程 / 结局图鉴 / 账本 / 帮助 | ui.js 各 `render*Page`；只读 state，零写、零 rng |
| 浮层互斥（同一时刻只有一个能挡推进） | ui.js `openOverlay` + `isOverlayOpen` |
| 键盘 `Space/Enter` 推进、`Esc` 关闭 | ui.js `onKey`（`e.repeat` 一律不吃） |

## 9. 测试 ↔ 数据表对照（改哪张表要看哪些钉）

```
node tests/run.js                # 全量（自动发现 tests/*.test.js）
node tools/coverage.js [--json]  # 事件可达性
浏览器打开 tools/checker.html      # 数据体检（缺字段/坏权重/坏条件/悬空引用/素材 manifest）
```

| 你改了什么 | 主要会碰到的测试文件 |
|---|---|
| `data/config.js` 常数 | `data.test.js`、`state.test.js`、`styles.test.js`（对比度/色 token）、`economy.test.js` |
| `data/courses.js` | `data.test.js`、`schedule.test.js`、`enrollment.test.js`、`exams.test.js`、`drop-course.test.js` |
| `data/locations.js` / `locAssets` | `map.test.js`、`data-driven-visual.test.js`、`ui-smoke.test.js`（地图与弹窗）、`styles.test.js` |
| `data/locNarration.js` | `locNarration.test.js`（41×4 覆盖钉） |
| `data/npcs.js` / `npcAssets` | `social.test.js`、`intel-appoint.test.js`、`data-driven-visual.test.js` |
| `data/events/*` | `checker.test.js`、`scripted-data.test.js`、`events-*.test.js`、`events-e2e.test.js`、`flags-registry.test.js`、`content-density.test.js`（40 卡/55 atom/12 节点/cooldown/曝光/资产） |
| `STATUSES` / 状态接线 | `status.test.js`（骨架）、`status-live.test.js`（生产者与 mods 消费口） |
| 期望度 / 经济拉扯 | `expectation.test.js`、`economy.test.js`、`main.test.js`（末账）、`personas.test.js` |
| `data/skills.js` / 技能接线 | `skills.test.js`（点数发放/门槛零写/三消费口/解锁行动/可达性/ES5/装载链）、`ui-smoke.test.js`（第五类浮层入单闸）、`save.test.js`（缺 skills 键的旧档补基线） |
| `data/case.js` / `data/events/case.js` / 案件接线 | `case.test.js`（引擎）、`case-content.test.js`（12 线索发放/晚启动/复放/工具）、`case-ui.test.js`（板面/指认/收束）、`checker.test.js` |
| 人物志档案 / NPC 文案 | `npc-bio.test.js`（简介不泄剧透/阶段或 keyevt 解锁/零写 state） |
| 主屏批量推进 / 今日卡 / 行动角标 | `play-bar.test.js`（事件即停/日界/周界/浮层闸/今日卡零写/疲劳角标） |
| 计划留存 / 地图搜索 | `plan-persist.test.js`、`map-tools.test.js`（seed 隔离/套用上周/清空/坏档软失败/搜索过滤/最近去过/显隐） |
| 计划/排程/设置 | `plan-settings.test.js`（资源 1:1/计划槽闭包/执行停事件/设置页可达/单闸）、`ui-assets.test.js`（贴图资产） |
| 手机壳 / 二级窗口 | `phone-ui.test.js`、`phone-windows.test.js`、`phone-ledger-help.test.js`、`ui-smoke.test.js`（单闸） |
| `js/save.js` / 版本 | `save.test.js` |
| 呈现与交互 | `ui-smoke.test.js`、`ui-main-inject.test.js`、`audio.test.js`、`styles.test.js` |
| 逐句演出表（`cams`/`voices`） | `stage-cue.test.js`（含缓动钉、读档排干钉、默认中性钉）、`checker.test.js` + `sample-content.test.js`（两码红样钉） |
| 范例文件本身 | `sample-content.test.js`（不上线钉 + 形制 + checker 零错 + when 可满足 + 真渲染 + 复放不破） |
| 引擎总线 | `main.test.js`、`p2-integration.test.js`、`p3a-integration.test.js`、`replay` 相关钉 |

---

## 10. 提交前自检清单

1. `node tests/run.js` 全绿（**基线只增不减**）。
2. 复放不破：同一 seed 两次整局 `JSON.stringify(state)` 相同（`tests/expectation.test.js`、`status-live.test.js`、`main.test.js` 各有钉）。新逻辑若碰了 rng，必须走四个合法入口之一。
3. 数据表：`tools/checker.html` 无 error；新增 flag 已进 `data/flags.js`。
4. 案件：`node tools/coverage.js` 的「未发放线索」必须为 0；案件事件必须 `case_started` 门控且周窗尾部 ≥17；`node tests/run.js` 里 `case-content` 的晚启动钉不得红。
5. 计划/设置：排程只写 `state.location/pendingAction`（玩家动作）；`planSlot` 绝不入 state；执行遇事件必须停；底栏不得再长出设置类按钮。
6. 人物志：`bio` 不许写剧透（阶段 0 就能读）；`story` 只准在阶段≥2 或 `keyevt_<id>_3` 后进 DOM。
7. 样式：`@keyframes` 只动 `transform/opacity/color`；`url()` 必须是仓库相对且落 `assets/img/`；顶层 `z-index` 用 `var(--z-*)`；毛玻璃只在 `@media (hover:hover)` 里；新色必须过 AA。
   玻璃面统一吃 `--glass-tint`/`--glass-tint-strong`/`--glass-line`/`--glass-edge`/`--glass-shadow`/`--glass-filter`/`--glass-sheen`（定义在 `styles/base.css` 两主题）；
   带次要小字的表面用 strong 档，全屏浮层不 blur，`.loc-card` 不叠第二层 blur；touch/高对比/降透明自动退化为可读 tint 或 `--panel`（`tests/glass.test.js` 钉 alpha 下限与最坏背景 AA）。
5. 不许把参考素材（竞品游戏的图/音频/文本/命名）复制进 `assets/` 或 `data/`。
6. 存档兼容：新字段只加 `createInitialState`，不 bump 版本；语义变更才写 `MIGRATIONS`。
