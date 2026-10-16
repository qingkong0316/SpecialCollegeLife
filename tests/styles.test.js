// tests/styles.test.js — 静态文件契约:存在性、viewport、触控尺寸、无 url() 外链
'use strict';
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const H = require('./harness');
const cases = [];
function test(name, fn){ cases.push([name, fn]); }
function read(rel) { return fs.readFileSync(path.join(H.ROOT, rel), 'utf8'); }

test('styles: base.css 与 ui.css 存在且被 index.html 引用', () => {
  assert.ok(read('styles/base.css').length > 0);
  const css = read('styles/ui.css');
  assert.ok(css.length > 0);
  const html = read('index.html');
  assert.ok(html.indexOf('styles/base.css') >= 0 && html.indexOf('styles/ui.css') >= 0);
});

test('styles: 移动端优先——viewport meta + 触控目标 >=44px + 抽屉/单列断言', () => {
  assert.ok(read('index.html').indexOf('viewport') >= 0);
  const css = read('styles/ui.css');
  assert.ok(/min-height:\s*44px/.test(css), '按钮触控尺寸 44px 规则缺失');
  assert.ok(/\.off\s*\{\s*display:\s*none/.test(css), '.off 隐藏规则缺失');
});

test('styles: 无外部资源引用(file:// 离线可玩；P3d 具名替换——旧「零 url(」放宽为「url 仅仓库相对且落 assets/img/」，禁协议外链与 @import 不变，语义等价强化)', () => {
  ['styles/base.css', 'styles/ui.css'].forEach(f => {
    const css = read(f);
    assert.strictEqual(css.indexOf('@import'), -1);
    assert.ok(!/url\((['"]?)(https?:)?\/\//.test(css), f + ' 禁协议外链 url()');
    (css.match(/url\((['"]?)([^'")]+)\1\)/g) || []).forEach(u =>
      assert.ok(u.indexOf('assets/img/') >= 0, f + ' url() 须落 assets/img/：' + u));
  });
});

test('styles: ui.js 从不写 innerHTML(源码级契约)', () => {
  assert.strictEqual(read('js/ui.js').indexOf('innerHTML'), -1);
});

// U2 流畅度纪律钉：所有 @keyframes 只允许动合成器友好属性（transform/opacity/颜色），
// 禁 filter/box-shadow/width/height/top/left/margin/padding——这些逐帧改触发重排/重绘，
// 是「效果卡顿」的根因（tut-breathe 旧动 box-shadow 即本钉要防的回归）。
test('styles: @keyframes 只动合成器属性（禁 filter/box-shadow/几何重排属性）', () => {
  const css = read('styles/ui.css');
  const BAD = ['filter', 'box-shadow', 'width', 'height', 'top', 'left', 'right',
    'bottom', 'margin', 'padding'];
  let idx = 0, checked = 0;
  while ((idx = css.indexOf('@keyframes', idx)) >= 0) {
    let b = css.indexOf('{', idx), depth = 0, end = b;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    const block = css.slice(b, end);
    const props = block.match(/([a-z-]+)\s*:/g) || [];
    props.forEach(p => {
      const name = p.replace(/\s*:/, '');
      assert.ok(BAD.indexOf(name) < 0,
        '@keyframes 内禁逐帧改 ' + name + '（合成器属性之外）：' + block.slice(0, 40));
    });
    checked++;
    idx = end;
  }
  assert.ok(checked >= 3, '至少扫到 tut-breathe/flash-in/tier-pulse 等关键帧，实得 ' + checked);
});

test('styles: 顶层 z-index 魔数(30/35/40/42/43/45/46)已迁 --z-* token（Issue 07，组件内层 0-3/4/6 保留裸值不受影响）', () => {
  const css = read('styles/ui.css');
  // 被 A2 迁移的 7 个顶层魔数：迁移后不得再以裸数字出现在任何 z-index: 声明里
  const migrated = [30, 35, 40, 42, 43, 45, 46];
  (css.match(/z-index:\s*([^;}]+)/g) || []).forEach(m => {
    const v = m.replace(/z-index:\s*/, '').trim();
    const num = parseInt(v, 10);
    assert.ok(migrated.indexOf(num) < 0,
      '顶层 z-index 魔数须迁 --z-* token，仍裸写：' + v);
  });
});

test('styles: viewport-fit=cover 须配套 env(safe-area-inset-*) 避让——#app/.settle-flash/.hud 字面钉死(Issue 08, A3 收紧)', () => {
  const html = read('index.html');
  if (html.indexOf('viewport-fit=cover') < 0) return;   // 未声明 cover 则本钉 N/A
  // 保底 presence 语义保留（旧钉所断），再升级为逐处字面：presence 只能证明「全库有一处」，
  // 证明不了 #app/结算条/HUD 这三个真正被刘海与 Home 条压住的部位各自是否避让。
  const raw = read('styles/ui.css');
  assert.ok(raw.indexOf('env(safe-area-inset-') >= 0,
    '声明 viewport-fit=cover 却全库零 safe-area 避让');
  // CSS 折行属排版细节非语义：连续空白压成单空格后做精确字面 indexOf，
  // 不引入大括号配平/规则顺序等全文件结构假设。
  const css = raw.replace(/\s+/g, ' ');
  assert.ok(css.indexOf('calc(12px + env(safe-area-inset-top))') >= 0,
    '#app padding 缺 calc(12px + env(safe-area-inset-top))');
  assert.ok(css.indexOf('calc(78px + env(safe-area-inset-bottom))') >= 0,
    '.settle-flash bottom 缺 calc(78px + env(safe-area-inset-bottom))');
  // .hud 吸顶容器避让：top 让开刘海，或负边距随 env 放大（二者至少其一须在）
  assert.ok(css.indexOf('top: env(safe-area-inset-top)') >= 0 ||
    css.indexOf('margin: calc(-12px - env(safe-area-inset-top))') >= 0,
    '.hud 吸顶容器缺 safe-area 避让（top: env(safe-area-inset-top) 与 calc 负边距至少其一在场）');
});

test('styles: backdrop-filter 只允许出现在 @media (hover:hover) 内(Issue 10/U2 纪律)', () => {
  // 注释里的属性名不是声明，先剥掉；再按大括号配平求出每个 @media 的区间与条件前言。
  const css = read('styles/ui.css').replace(/\/\*[\s\S]*?\*\//g, '');
  const medias = [];
  let at = 0;
  while ((at = css.indexOf('@media', at)) >= 0) {
    const b = css.indexOf('{', at);
    if (b < 0) break;
    let depth = 0, end = b;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    medias.push({ cond: css.slice(at, b), from: b, to: end });
    at = end;
  }
  const hits = [];
  const re = /backdrop-filter\s*:/g;                    // 只数真声明
  for (let m; (m = re.exec(css));) hits.push(m.index);
  hits.forEach(pos => {
    const inHover = medias.some(x => pos > x.from && pos < x.to &&
      /hover\s*:\s*hover/.test(x.cond));
    assert.ok(inHover,
      '基础规则区不得出现 backdrop-filter（手机 GPU 逐帧重高斯），须收进 hover:hover 媒体查询：'
        + css.slice(pos, pos + 34));
  });
  assert.ok(hits.length >= 2,
    '桌面 blur 不得靠「全删声明」绕过本钉，title-card/loc-modal 两处须仍在场，实得 ' + hits.length);
});

test('styles: 按钮四态在场——hover/active/focus-visible(Issue 06)', () => {
  const css = read('styles/ui.css');
  assert.ok(/button:hover/.test(css), '缺 button:hover');
  assert.ok(/button:active/.test(css), '缺 button:active');
  assert.ok(/button:focus-visible/.test(css), '缺 button:focus-visible');
});

// ---- P3e-final I-4：结算浮条「反相配对」token 的 WCAG AA 守卫（纯文本解析，无 CSS 引擎）----
// 为什么必须钉死两件事：
//  ① 在场 + 非冗余：--energy-inv/--stress-inv 是「压在 --fg 底板上的对侧明度档」——浅主题
//     底板深 ⇒ inv 取亮档，深主题底板浅 ⇒ inv 取暗档。删掉 body.theme-dark 里那两行（夜间段
//     退回 :root 的亮档）就落成 2.16:1/1.81:1 的几不可读（这正是 D4 审查点名的失效路径）；
//     把 inv 与**同块**的 --energy/--stress 写成同值（交叉配对冗余）则反相语义名存实亡。两条都封。
//  ② 数值下限：每块各以**本块 --fg** 为底板算 WCAG 相对亮度对比度，断言 ≥4.5（AA 正文）。
//     实测基线（本钉落地时算得）：
//       深主题 --energy-inv #2e7451 vs --fg #ece6d8 = **4.52（余量仅 0.02，本波最紧的一条）**
//       深主题 --stress-inv #9e3b35 vs 同底板 = 5.39
//       浅主题 --energy-inv #6fc08a vs --fg #1f3a3d = 5.54
//       浅主题 --stress-inv #e08b86 vs 同底板 = 4.74
//     ⚠ 动 --fg / --energy / --stress / --energy-inv / --stress-inv 任一发丝都会撞此钉
//     （深主题那 0.02 余量首当其冲）——要改值必须连带重算配色，禁止静默削弱本钉断言。
test('styles: 反相配对 token(--energy-inv/--stress-inv) 对同块 --fg 的对比度 ≥4.5 且非冗余(P3e-final I-4)', () => {
  const css = read('styles/base.css');
  // 取块：选择器字面 **紧跟 {** 起做的大括号配平区间（两块内均无嵌套规则）。
  // 必须带 { 一起匹配：base.css 头部注释里就写了「body.theme-dark」，裸 indexOf 选择器
  // 会命中注释、把后面第一条 `* { … }` 当成取块对象（本钉落地时踩过一次假红）。
  function blockOf(sel) {
    const m = new RegExp(sel.replace(/\./g, '\\.') + '\\s*\\{').exec(css);
    assert.ok(m, 'base.css 缺块：' + sel);
    const open = m.index + m[0].length - 1;
    let depth = 0, end = open;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    assert.ok(end > open, '块体不完整：' + sel);
    return css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');   // 剥注释免被说明文字误判
  }
  function declOf(block, token) {
    const m = block.match(new RegExp('(^|[;\\s])' + token + '\\s*:\\s*([^;]+);'));
    return m ? m[2].trim() : null;
  }
  function rgb(hex) {
    const h = hex.replace('#', '');
    const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    assert.ok(/^[0-9a-fA-F]{6}$/.test(f), '非 6 位十六进制色值：' + hex);
    return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
  }
  function lum(hex) {   // WCAG 2.x 相对亮度
    return [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
      const c = rgb(hex)[i] / 255;
      return sum + k * (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    }, 0);
  }
  function contrast(a, b) {   // 两色对比度（大/小，恒 ≥1）
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  [[':root', '浅主题'], ['body.theme-dark', '深主题']].forEach(pair => {
    const block = blockOf(pair[0]), label = pair[1];
    ['--fg', '--energy', '--stress', '--energy-inv', '--stress-inv'].forEach(t =>
      assert.ok(declOf(block, t), label + '(' + pair[0] + ') 缺定义 ' + t +
        '——反相配对缺一档即退回同侧明度（2.16:1/1.81:1 量级）'));
    const fg = declOf(block, '--fg');
    [['--energy-inv', '--energy'], ['--stress-inv', '--stress']].forEach(t => {
      const inv = declOf(block, t[0]), same = declOf(block, t[1]);
      // ③ 非冗余：inv 档不得等于同块本侧档（相等即「反相」只是换了个名字）
      assert.ok(inv.toLowerCase() !== same.toLowerCase(),
        label + ' ' + t[0] + ' 与同块 ' + t[1] + ' 同值（' + inv + '）＝交叉配对冗余，反相语义失守');
      // ② 下限：以本块 --fg 为底板算 WCAG 对比度（断言口径：AA 正文 4.5）
      const ratio = contrast(fg, inv);
      assert.ok(ratio >= 4.5, label + ' ' + t[0] + ' ' + inv + ' 压在 --fg ' + fg +
        ' 上对比度仅 ' + ratio.toFixed(3) + '（<4.5 AA 正文线，深主题余量本就 0.02）');
    });
  });
});

test('styles: P3f-W4 过渡关键帧在场（相位上浮 + 立绘/浮层/头像入场）', () => {
  const css = read('styles/ui.css');
  assert.ok(/@keyframes panel-fade\s*\{[^}]*transform/.test(css),
    'panel-fade 应含 transform（相位转场上浮，非纯 opacity）');
  ['portrait-in', 'overlay-in', 'avatar-bob'].forEach(k =>
    assert.ok(css.indexOf('@keyframes ' + k) >= 0, '缺 @keyframes ' + k));
  assert.ok(/\.map-avatar\.moving\s*\{[^}]*animation/.test(css), '头像 .moving 应挂 animation（行走起伏）');
});

// ---- P3k 终检 E（整支复审 Imp#6）：说话者名牌色板 --spk-* 的 AA 对比回归钉 ----
// 动机：T3 落地时复审独立复算过两主题各 5 色（全过 AA），但**没有钉**——此后任何人改
// --spk-* 或 --spk-ink 都可能把名牌字色悄悄拉到不可读（.scene-name 走 var(--spk-ink) 压
// var(--spk-*) 底，见 styles/ui.css:294-303）。helper 与 I-4 那条反相配对钉同源同口径
// （那批 helper 住在 I-4 测试体内、非文件作用域，故此处按原样复制，不改既有钉）。
// 实算基线（本钉落地时算得，最低的是浅主题 --spk-chen 5.763，余量 1.26）：
//   浅主题 ink #f4f6f7：lin 6.486 / zhao 6.147 / chen 5.763 / xiaoman 6.039 / narr 6.673
//   深主题 ink #eef2f4：lin 8.033 / zhao 8.046 / chen 7.940 / xiaoman 7.893 / narr 8.166
test('styles: 说话者名牌色板 --spk-* 五色对同块 --spk-ink 的对比度 ≥4.5（浅/深两主题，P3k 终检 E）', () => {
  const css = read('styles/base.css');
  function blockOf(sel) {
    const m = new RegExp(sel.replace(/\./g, '\\.') + '\\s*\\{').exec(css);
    assert.ok(m, 'base.css 缺块：' + sel);
    const open = m.index + m[0].length - 1;
    let depth = 0, end = open;
    for (; end < css.length; end++) {
      if (css[end] === '{') depth++;
      else if (css[end] === '}') { depth--; if (!depth) break; }
    }
    assert.ok(end > open, '块体不完整：' + sel);
    return css.slice(open + 1, end).replace(/\/\*[\s\S]*?\*\//g, '');   // 剥注释免被说明文字误判
  }
  function declOf(block, token) {
    const m = block.match(new RegExp('(^|[;\\s])' + token + '\\s*:\\s*([^;]+);'));
    return m ? m[2].trim() : null;
  }
  function rgb(hex) {
    const h = hex.replace('#', '');
    const f = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
    assert.ok(/^[0-9a-fA-F]{6}$/.test(f), '非 6 位十六进制色值：' + hex);
    return [parseInt(f.slice(0, 2), 16), parseInt(f.slice(2, 4), 16), parseInt(f.slice(4, 6), 16)];
  }
  function lum(hex) {   // WCAG 2.x 相对亮度
    return [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
      const c = rgb(hex)[i] / 255;
      return sum + k * (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
    }, 0);
  }
  function contrast(a, b) {   // 两色对比度（大/小，恒 ≥1）
    const la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  [[':root', '浅主题'], ['body.theme-dark', '深主题']].forEach(pair => {
    const block = blockOf(pair[0]), label = pair[1];
    const ink = declOf(block, '--spk-ink');
    assert.ok(ink, label + '(' + pair[0] + ') 缺定义 --spk-ink——名牌字色是五块底的共用墨色');
    ['--spk-lin', '--spk-zhao', '--spk-chen', '--spk-xiaoman', '--spk-narr'].forEach(t => {
      const bg = declOf(block, t);
      assert.ok(bg, label + ' 缺定义 ' + t + '（名牌底档）');
      const ratio = contrast(ink, bg);
      assert.ok(ratio >= 4.5, label + ' ' + t + ' ' + bg + ' 压 ' + ink +
        ' 名牌墨色对比度仅 ' + ratio.toFixed(3) + '（<4.5 AA 正文线，静默改色板的失效路径）');
    });
  });
});

module.exports = { cases };
