// tests/fake-dom.js — 提交化最小假 DOM:够 ui 用,够断言查
'use strict';
function createEl(tag) {
  var n = { tag: tag, children: [], parent: null, listeners: {},
            className: '', id: '', type: '', disabled: false, style: {}, _text: '' };
  n.appendChild = function (c) { c.parent = n; n.children.push(c); return c; };
  n.removeChild = function (c) {
    var i = n.children.indexOf(c);
    if (i >= 0) { n.children.splice(i, 1); c.parent = null; }
    return c;
  };
  n.addEventListener = function (ev, fn) { (n.listeners[ev] = n.listeners[ev] || []).push(fn); };
  // W3 线索墙：SVG 走 setAttribute；最小写入即属性可读（getAttribute 回读同一份）。
  n.setAttribute = function (k, v) { n[k] = v; };
  n.getAttribute = function (k) {
    return Object.prototype.hasOwnProperty.call(n, k) ? n[k] : null;
  };
  n.click = function () {
    if (n.disabled) throw new Error('fake-dom: 点击了 disabled 按钮 <' + n._text + '>');
    (n.listeners.click || []).forEach(function (f) { f({ type: 'click' }); });
  };
  Object.defineProperty(n, 'firstChild', { get: function () { return n.children[0] || null; } });
  Object.defineProperty(n, 'textContent', {
    get: function () { return n._text; },
    set: function (v) { n._text = String(v); }
  });
  Object.defineProperty(n, 'innerHTML', {
    get: function () { return ''; },
    set: function () { throw new Error('fake-dom: 渲染层禁用 innerHTML(防注入)'); }
  });
  n.descendants = function () {
    var out = [n];
    n.children.forEach(function (c) { out = out.concat(c.descendants()); });
    return out;
  };
  return n;
}
function makeDom() {
  var doc = { readyState: 'complete', _ids: {}, listeners: {},
    createElement: createEl,
    createElementNS: function (ns, tag) { return createEl(tag); },
    getElementById: function (id) { return doc._ids[id]; },
    addEventListener: function (ev, fn) { (doc.listeners[ev] = doc.listeners[ev] || []).push(fn); } };
  doc.body = createEl('body');
  var app = createEl('main'); app.id = 'app';
  doc._ids.app = app; doc.body.appendChild(app);
  return doc;
}
function findButton(rootNode, text) {      // 首个文本包含 text 的按钮
  return rootNode.descendants().filter(function (n) {
    return n.tag === 'button' && n._text.indexOf(text) >= 0;
  })[0];
}
function findButtonExact(rootNode, text) { // 精确等值(避免 '自习' 撞上 '24h自习区')
  return rootNode.descendants().filter(function (n) {
    return n.tag === 'button' && n._text === text;
  })[0];
}
function findNode(rootNode, text) {        // 任意标签的文本包含
  return rootNode.descendants().filter(function (n) {
    return n._text.indexOf(text) >= 0;
  })[0];
}
function hasClass(rootNode, cls) {
  return rootNode.descendants().some(function (n) {
    return (' ' + n.className + ' ').indexOf(' ' + cls + ' ') >= 0;
  });
}
module.exports = { makeDom, findButton, findButtonExact, findNode, hasClass };
