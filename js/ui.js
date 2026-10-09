// js/ui.js
(function (root) {
  'use strict';
  function mount() {
    var doc = root.document;
    if (!doc) return;
    var G = root.Game;
    var state = G.state.createInitialState(1);
    var btn = doc.getElementById('next');
    var out = doc.getElementById('status');

    function render() {
      if (state.ended) {
        out.textContent = '本学期结束（已结算 ' + state.settledCount + ' 段）';
        btn.disabled = true;
        return;
      }
      var r = state.resources;
      out.textContent =
        '第' + state.week + '周 · 第' + state.day + '天 · ' + G.clock.slotName(state) +
        '（第 ' + G.clock.index(state) + ' / ' + G.clock.totalSlots() + ' 段，' +
        '已结算 ' + state.settledCount + '；钱 ' + r.money + ' 精力 ' + r.energy + ' 疲劳 ' + r.fatigue + '）';
    }

    btn.addEventListener('click', function () {
      G.main.step(state);
      render();
    });
    render();
  }

  root.Game = root.Game || {};
  root.Game.ui = { mount: mount };

  if (root.document) {
    if (root.document.readyState === 'loading') {
      root.document.addEventListener('DOMContentLoaded', mount);
    } else {
      mount();
    }
  }
})(typeof window !== 'undefined' ? window : globalThis);
