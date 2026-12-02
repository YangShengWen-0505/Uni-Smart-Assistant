/*
 * 目標分數與多方案比較（US-004，角色 B）。
 * 分數只輸入一次，最多 3 種方案各自有權重；計算來自 core/targets.js。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var iconEl = App.dom.iconEl;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var TC = window.TargetCore;

  function persist() { S.saveTarget(); }

  /** 輸入表格：列為項目、欄為方案（權重）；方案名稱可改 */
  function renderTable() {
    var t = S.target;
    var head = document.getElementById('t-head');
    head.textContent = '';
    head.appendChild(el('th', { text: '項目' }));
    head.appendChild(el('th', { className: 'num', text: '已取得分數' }));
    t.schemeNames.forEach(function (n, j) {
      var nameIn = el('input', { className: 'name', type: 'text', value: n, maxlength: '12', 'aria-label': '方案名稱' });
      nameIn.addEventListener('input', function () { t.schemeNames[j] = nameIn.value; persist(); });
      head.appendChild(el('th', {}, [nameIn]));
    });
    head.appendChild(el('th', { text: '' }));

    var tbody = document.getElementById('t-rows');
    tbody.textContent = '';
    t.items.forEach(function (it, i) {
      var nameIn = el('input', { className: 'name', type: 'text', value: it.name, maxlength: '20', 'aria-label': '項目名稱' });
      var scoreIn = el('input', { className: 'score-input', type: 'number', min: '0', max: '100', step: '0.5', value: it.score, placeholder: '未輸入', 'aria-label': '已取得分數' });
      nameIn.addEventListener('input', function () { it.name = nameIn.value; persist(); });
      scoreIn.addEventListener('input', function () { it.score = scoreIn.value; persist(); });
      var cells = [el('td', {}, [nameIn]), el('td', { className: 'num' }, [scoreIn])];
      t.schemeNames.forEach(function (_, j) {
        var wIn = el('input', { className: 'num', type: 'number', min: '0', max: '100', step: '1', value: it.weights[j], 'aria-label': '權重 %' });
        wIn.addEventListener('input', function () { it.weights[j] = wIn.value; persist(); });
        cells.push(el('td', { className: 'num' }, [wIn]));
      });
      var delBtn = el('button', { className: 'btn danger small', type: 'button', text: '刪除' });
      delBtn.addEventListener('click', function () {
        t.items.splice(i, 1);
        persist();
        renderTable();
      });
      cells.push(el('td', {}, [delBtn]));
      tbody.appendChild(el('tr', {}, cells));
    });
    document.getElementById('t-target').value = t.target;
  }

  /** 每個方案的結果；最省力的方案標示「最省力」 */
  function renderResults(compared) {
    var box = document.getElementById('t-result');
    box.textContent = '';
    var easiest = TC.easiestSchemes(compared.results);
    compared.results.forEach(function (r) {
      var text, cls, icon, badge = null;
      if (r.error) {
        text = r.name + '：設定有誤，' + r.error;
        cls = 'impossible'; icon = 'x';
      } else if (r.status === 'achieved') {
        text = r.name + '：目前已取得 ' + r.earned + ' 分，已達目標。';
        cls = 'achieved'; icon = 'check';
      } else if (r.status === 'needed') {
        text = r.name + '：剩餘項目平均需要 ' + r.neededAvg + ' 分（已取得 ' + r.earned + ' 分，剩餘權重 ' + r.remainingWeight + '%）';
        if (easiest.indexOf(r.name) !== -1) {
          badge = el('span', { className: 'badge' }, [iconEl('star'), el('span', { text: '最省力' })]);
        }
        cls = 'needed'; icon = 'alert';
      } else {
        text = r.name + '：即使剩餘項目都拿 100 分，仍無法達到目標（目前 ' + r.earned + ' 分）。';
        cls = 'impossible'; icon = 'x';
      }
      var content = el('span', { text: text });
      if (badge) content.appendChild(badge);
      box.appendChild(el('div', { className: 'result ' + cls, role: 'status' }, [iconEl(icon), content]));
    });
  }

  function init() {
    renderTable();

    document.getElementById('t-add-item').addEventListener('click', function () {
      S.target.items.push({ name: '新項目', score: '', weights: [0, 0, 0] });
      persist();
      renderTable();
    });

    document.getElementById('t-target').addEventListener('input', function (e) {
      S.target.target = e.target.value;
      persist();
    });

    document.getElementById('t-compare').addEventListener('click', function () {
      var msg = document.getElementById('t-msg');
      var t = S.target;
      var schemes = t.schemeNames.map(function (name, j) {
        return {
          name: name,
          items: t.items.map(function (it) {
            return { name: it.name, weight: it.weights[j], score: it.score };
          })
        };
      });
      var compared = TC.compareSchemes(schemes, t.target);
      if (compared.error) {
        setMsg(msg, compared.error, true);
        document.getElementById('t-result').textContent = '';
        return;
      }
      setMsg(msg, '');
      renderResults(compared);
    });
  }

  App.ui.target = { init: init };
})(window.App);
