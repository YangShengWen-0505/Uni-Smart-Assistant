/*
 * 及格風險（US-003、US-006）與各項目個別需要多少（故事 2，V-003-E）。
 * 計算來自 core/grades.js 與 core/risk.js，這裡只負責表格與結果顯示。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var iconEl = App.dom.iconEl;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var GC = window.GradeCore;
  var RK = window.RiskCore;

  /** US-006：風險等級即時顯示（只要輸入改變就重新評估） */
  function update() {
    var box = document.getElementById('g-risk');
    if (!box || !RK) return;
    var g = S.grades;
    var r = RK.assessRisk(g.items, g.passLine, S.riskThresholds());
    var riskIcon = { safe: 'check', achieved: 'check', watch: 'alert', danger: 'alert', failed: 'x', invalid: 'x', no_data: 'info' };
    box.textContent = '';
    box.appendChild(el('div', { className: 'result ' + r.level, role: 'status' }, [
      iconEl(riskIcon[r.level] || 'info'), el('span', { text: r.message })
    ]));

    // v1.24：無法及格時提供停修方向（只給建議，期限與規定以教務處為準）
    var advice = RK.withdrawalAdvice(r.level);
    if (advice) {
      box.appendChild(el('div', { className: 'result failed', role: 'status' }, [iconEl('alert'), el('span', { text: advice })]));
    }

    // v1.24：A+（90 分）需要的分數；沒有輸入或格式錯誤時不顯示
    if (r.level !== 'invalid' && r.level !== 'no_data') {
      var t = RK.targetRequirement(g.items, 90);
      if (t && !t.error) {
        var txt, cls;
        if (t.status === 'achieved') { txt = 'A+（90 分）：目前已達標。'; cls = 'achieved'; }
        else if (t.status === 'needed') { txt = 'A+（90 分）：剩餘項目平均需要 ' + t.neededAvg + ' 分。'; cls = 'needed'; }
        else { txt = 'A+（90 分）：即使剩餘項目都 100 分也無法達到。'; cls = 'impossible'; }
        box.appendChild(el('div', { className: 'result ' + cls, role: 'status' }, [iconEl('info'), el('span', { text: txt })]));
      }
    }
  }

  /** 儲存成績並更新風險 */
  function persist() { S.saveGrades(); update(); }

  /** 成績表格（項目、權重、分數）與及格線 */
  function renderRows() {
    var tbody = document.getElementById('grade-rows');
    tbody.textContent = '';
    S.grades.items.forEach(function (it, i) {
      var nameIn = el('input', { className: 'name', type: 'text', value: it.name, maxlength: '20', 'aria-label': '項目名稱' });
      var wIn = el('input', { className: 'num', type: 'number', min: '0', max: '100', step: '1', value: it.weight, 'aria-label': '權重' });
      var sIn = el('input', { className: 'score-input', type: 'number', min: '0', max: '100', step: '0.5', value: it.score, placeholder: '未輸入', 'aria-label': '分數' });
      nameIn.addEventListener('input', function () { it.name = nameIn.value; persist(); });
      wIn.addEventListener('input', function () { it.weight = wIn.value; persist(); });
      sIn.addEventListener('input', function () { it.score = sIn.value; persist(); });
      var delBtn = el('button', { className: 'btn danger small', type: 'button', text: '刪除' });
      delBtn.addEventListener('click', function () {
        S.grades.items.splice(i, 1);
        persist();
        renderRows();
      });
      tbody.appendChild(el('tr', {}, [
        el('td', {}, [nameIn]),
        el('td', { className: 'num' }, [wIn]),
        el('td', { className: 'num' }, [sIn]),
        el('td', {}, [delBtn])
      ]));
    });
    document.getElementById('g-pass').value = S.grades.passLine;
    update();
  }

  /** 「必要分數」計算結果 */
  function renderResult(r, pass) {
    var box = document.getElementById('g-result');
    box.textContent = '';
    var icon, text;
    if (r.status === 'achieved') {
      icon = 'check';
      text = '目前加權已達 ' + r.earned + ' 分，已達及格線 ' + pass + ' 分。';
    } else if (r.status === 'needed') {
      icon = 'alert';
      text = '目前已取得 ' + r.earned + ' 分（剩餘權重 ' + r.remainingWeight + '%）。' +
        '剩餘項目平均需要 ' + r.neededAvg + ' 分以上才能及格（及格線 ' + pass + '）。';
    } else {
      icon = 'x';
      text = '即使剩餘項目都拿 100 分，仍無法達到及格線 ' + pass + ' 分（目前 ' + r.earned + ' 分）。';
    }
    box.appendChild(el('div', { className: 'result ' + r.status, role: 'status' }, [iconEl(icon), el('span', { text: text })]));
  }

  /** US-003 故事 2：每個尚未輸入的項目各自需要多少分 */
  function renderPerItem() {
    var box = document.getElementById('pi-result');
    box.textContent = '';
    var others = document.getElementById('pi-others').value;
    var r = GC.perItemRequired(S.grades.items, S.grades.passLine, others);
    if (r.error) { box.appendChild(el('div', { className: 'result impossible', text: r.error })); return; }
    if (r.status === 'achieved') {
      box.appendChild(el('div', { className: 'result achieved', text: '目前已達及格線，不需要再計算。' }));
      return;
    }
    if (r.items.length === 0) {
      box.appendChild(el('div', { className: 'result impossible', text: '沒有尚未輸入的項目，但仍未達及格線。' }));
      return;
    }
    r.items.forEach(function (it) {
      var text = it.impossible
        ? it.name + '（權重 ' + it.weight + '%）：即使拿 100 分，在其他項目都是 ' + others + ' 分的情況下仍無法及格。'
        : it.name + '（權重 ' + it.weight + '%）：需要 ' + it.neededScore + ' 分（假設其他未輸入項目皆為 ' + others + ' 分）';
      box.appendChild(el('div', { className: 'result ' + (it.impossible ? 'impossible' : 'needed'), text: text }));
    });
  }

  function init() {
    document.getElementById('add-item').addEventListener('click', function () {
      S.grades.items.push({ name: '新項目', weight: 0, score: '' });
      persist();
      renderRows();
    });

    document.getElementById('g-pass').addEventListener('input', function (e) {
      S.grades.passLine = e.target.value;
      persist();
    });

    document.getElementById('calc-grade').addEventListener('click', function () {
      var msg = document.getElementById('g-msg');
      var err = GC.validateGrades(S.grades.items, S.grades.passLine);
      if (err) {
        setMsg(msg, err, true);
        document.getElementById('g-result').textContent = '';
        return;
      }
      setMsg(msg, '');
      renderResult(GC.requiredScore(S.grades.items, S.grades.passLine), Number(S.grades.passLine));
    });

    document.getElementById('pi-calc').addEventListener('click', renderPerItem);
  }

  App.ui.risk = { init: init, renderRows: renderRows, update: update };
})(window.App);
