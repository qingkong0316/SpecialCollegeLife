# 事件继承 extends mini-spec（规范五条 · #4 · 2026-10-13）

依据：`docs/DEEP_RESEARCH_同类游戏开发逻辑规范.md` §9（CDDA `abstract` + `copy-from`：模板不实例化、
子按字段覆盖，"新值覆盖旧值" [19]）——量产 300+ 事件时最大的省力点。边界=**中风险·只改装配层**。

- **落点**：`js/events.js` 的 `pool()` 装配处新增 `resolveExtends(list)`，在四桶 concat 之后、
  任何消费面（`firstTier`/`ambientPick`/`gated`/`seedMainline` 之外的 pool 读者）之前**归一次**。
  `seedMainline` 只读 `bucket('eventsMain')` 原桶——它判的是 `onceFlag/when.week`，
  继承子事件的覆盖位若落在 `when.week` 上会与注入面分叉 ⇒ 本波把 `seedMainline` 改读 `pool()`
  的 eventsMain 子集？**不改**：现网无 extends 使用者，改读面会动 seedMainline 的既有钉测；
  留 P5 与内容批次一起接（在代码注释里显式登记这一处"继承暂不覆盖 seedMainline 面"）。
- **合并语义**：事件对象带 `extends:'<parentId>'` ⇒ 以父条目为基底深合并。
  ① 同名键子覆盖父；② 两侧都是纯对象 ⇒ 递归合（`when`/`scene`/`where` 可只写差异位）；
  ③ 数组与 `choices` ⇒ **整组覆盖不拼接**；④ 归一产物删掉 `extends` 键（幂等：再归一次结果不变）。
- **纪律**：解析**不烧 rng**、**绝不写共享数据对象**（子事件产出新对象，父条目与原始桶逐字节不动）；
  无 `extends` 的事件 ⇒ **返回原对象引用**（旧行为零影响，`pool()` 元素身份不变）；
  父 id 悬空或链成环 ⇒ `extends` 视为无操作、原样返回子条目（不抛——装配期抛错会炸掉整局抽事件）。
  链式继承（孙→子→父）按 memo 解到底；memo 只在**单次 pool() 调用内**生效，
  不跨调用缓存（测试会就地 `data.eventsMain.push(...)`，跨调用缓存会读到脏快照）。
- **新钉 ×3**（`tests/events-extends.test.js`）：① 继承合并正确（父基底 + 子只写差异位）；
  ② 子覆盖父（`choices` 整组替换、不拼接；同名标量覆盖）；③ 无 extends 零影响
  （同引用 + `JSON.stringify(pool())` 与未启用解析时逐字节相等）。
  另钉：悬空父/成环容忍、幂等复跑、父条目未被污染。
