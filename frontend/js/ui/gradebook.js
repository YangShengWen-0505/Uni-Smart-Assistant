/*
 * 各科成績（v1.24，第二、三階段）：每門課的成績項目、各科摘要、GPA 換算與門檻、策略性棄保模擬。
 * 計算來自 core/courseGrades.js、core/gpa.js、core/strategy.js，這裡只負責表格與結果顯示。
 * 注意：成績與等第對照表只是示範，各校規定不同，請以教務處公告為準。
 */
(function (App) {
  'use strict';

  var el = App.dom.el;
  var iconEl = App.dom.iconEl;
  var setMsg = App.dom.setMsg;
  var S = App.state;
  var GC = window.GradeCore;
  var RK = window.RiskCore;
  var CG = window.CourseGradeCore;
  var GPA = window.GpaCore;
  var ST = window.StrategyCore;
  var HC = window.HealthCore;
  var PC = window.PlannerCore;

  var PRIORITY_TEXT = { high: '高', mid: '中', low: '低' };
  var ready = false;
  var selected = 0;     // 目前編輯的課程（S.courses 的索引）
  var gpaTerm = '';     // GPA 的學期篩選（空字串代表全部學期）

  function scaleOf() { return S.settings.gpaScale || GPA.DEFAULT_SCALE; }

  function thresholdOf() {
    var t = S.settings.gpaThreshold;
    return (t === '' || t == null) ? GPA.DEFAULT_THRESHOLD : Number(t);
  }

  /** 課程的成績，沒有時自動建立預設項目 */
  function gradesOf(c) {
    if (!c.grades) c.grades = CG.defaultGrades();
    return c.grades;
  }

  function hasScore(it) { return it.score !== '' && it.score !== null && it.score !== undefined; }

  /** 課程目前的摘要資料（含顯示用的學分與類別） */
  function summaryOf(c) {
    var v = S.courseView(c);
    return CG.summarize({ name: c.name, credits: v.credits, grades: c.grades }, scaleOf());
  }

  /** 儲存後重畫衍生的區塊（不重畫編輯列，避免輸入時失去焦點） */
  function persist() {
    S.saveCourses();
    renderDerived();
  }

  function renderDerived() {
    renderCourseResult();
    renderSummary();
    renderGpa();
    renderTrend();
    renderSim();
    if (App.ui.overview) App.ui.overview.render();
  }

  /** v1.29：各學期 GPA（依學期分別計算，不受上方學期篩選影響） */
  function renderTrend() {
    var box = document.getElementById('gpa-trend');
    if (!box || !HC || !PC) return;
    box.textContent = '';
    if (S.courses.length === 0) {
      box.appendChild(el('div', { className: 'empty', text: '尚未新增課程。' }));
      return;
    }
    var sc = scaleOf();
    var items = S.courses.map(function (c) {
      var s = summaryOf(c);
      return { term: c.term || '', score: s.final, credits: s.credits };
    });
    var rows = GPA.trendByTerm(items, sc);
    if (!rows.some(function (r) { return r.gpa != null; })) {
      box.appendChild(el('div', { className: 'empty', text: '尚無已完成的最終成績，無法計算各學期 GPA。' }));
      return;
    }
    var maxGp = Math.max.apply(null, sc.map(function (r) { return Number(r.gp) || 0; })) || 1;
    var labels = {};
    PC.TERMS.forEach(function (t) { labels[t.key] = t.label; });
    rows.forEach(function (r) {
      var name = r.term ? (labels[r.term] || r.term) : '未排入學期';
      var text, bar = '';
      if (r.gpa == null) {
        text = '尚無最終成績（' + r.pending + ' 科待完成）';
      } else {
        text = 'GPA ' + r.gpa + '（' + r.count + ' 科，' + r.credits + ' 學分）';
        if (r.pending) text += '，另 ' + r.pending + ' 科未計入';
        bar = HC.barText(Math.round(r.gpa / maxGp * 100));
      }
      box.appendChild(el('div', { className: 'tbar' }, [
        el('span', { className: 'tbar-label', text: name }),
        el('span', { className: 'tbar-bar', 'aria-hidden': 'true', text: bar }),
        el('span', { className: 'tbar-text', text: text })
      ]));
    });
  }

  /** 課程下拉選單 */
  function renderSelect() {
    var sel = document.getElementById('gb-course');
    sel.textContent = '';
    S.courses.forEach(function (c, i) {
      sel.appendChild(el('option', { value: String(i), text: c.name }));
    });
    if (selected >= S.courses.length) selected = 0;
    sel.value = String(selected);
  }

  /** 目前課程的成績項目編輯列 */
  function renderRows() {
    var tbody = document.getElementById('gb-rows');
    tbody.textContent = '';
    var passIn = document.getElementById('gb-pass');
    var addBtn = document.getElementById('gb-add');
    var course = S.courses[selected];
    if (!course) {
      passIn.disabled = true;
      addBtn.disabled = true;
      tbody.appendChild(el('tr', {}, [el('td', { colspan: '4', className: 'empty', text: '請先在「修課」新增課程。' })]));
      return;
    }
    passIn.disabled = false;
    addBtn.disabled = false;
    var g = gradesOf(course);
    passIn.value = String(g.passLine);
    g.items.forEach(function (it, i) {
      var nameIn = el('input', { className: 'name', type: 'text', value: it.name, maxlength: '20', 'aria-label': '項目名稱' });
      var wIn = el('input', { className: 'num', type: 'number', min: '0', max: '100', step: '1', value: String(it.weight), 'aria-label': '權重' });
      var sIn = el('input', { className: 'score-input', type: 'number', min: '0', max: '100', step: '0.5', value: hasScore(it) ? String(it.score) : '', placeholder: '未輸入', 'aria-label': '分數' });
      nameIn.addEventListener('input', function () { it.name = nameIn.value; persist(); });
      wIn.addEventListener('input', function () { it.weight = wIn.value; persist(); });
      sIn.addEventListener('input', function () { it.score = sIn.value; persist(); });
      var delBtn = el('button', { className: 'btn danger small', type: 'button', text: '刪除' });
      delBtn.addEventListener('click', function () {
        g.items.splice(i, 1);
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
  }

  /** 目前課程的結果：目前平均、還需分數、A+ 目標與停修建議 */
  function renderCourseResult() {
    var box = document.getElementById('gb-course-result');
    if (!box) return;
    box.textContent = '';
    var course = S.courses[selected];
    if (!course) return;
    var g = gradesOf(course);
    var err = GC.validateGrades(g.items, g.passLine);
    if (err) {
      setMsg(document.getElementById('gb-msg'), err, true);
      box.appendChild(el('div', { className: 'result invalid', role: 'status' }, [iconEl('x'), el('span', { text: err })]));
      return;
    }
    setMsg(document.getElementById('gb-msg'), '');
    var s = summaryOf(course);
    if (!s.hasScores) {
      box.appendChild(el('div', { className: 'result no_data', role: 'status' }, [iconEl('info'), el('span', { text: '尚未輸入任何分數。' })]));
      return;
    }
    var pass = Number(g.passLine);
    var text, cls, icon;
    if (s.status === 'achieved') { text = '目前加權已達 ' + s.earned + ' 分，已達及格線 ' + pass + ' 分。'; cls = 'achieved'; icon = 'check'; }
    else if (s.status === 'needed') { text = '目前已取得 ' + s.earned + ' 分（剩餘權重 ' + s.remainingWeight + '%）。剩餘項目平均需要 ' + s.neededAvg + ' 分以上才能及格（及格線 ' + pass + '）。'; cls = 'needed'; icon = 'alert'; }
    else { text = '即使剩餘項目都拿 100 分，仍無法達到及格線 ' + pass + ' 分（目前 ' + s.earned + ' 分）。'; cls = 'impossible'; icon = 'x'; }
    box.appendChild(el('div', { className: 'result ' + cls, role: 'status' }, [iconEl(icon), el('span', { text: text })]));

    if (s.final != null) {
      box.appendChild(el('div', { className: 'result achieved', role: 'status' }, [
        iconEl('check'),
        el('span', { text: '最終成績 ' + s.final + ' 分，等第 ' + (s.letter || '—') + '，積點 ' + (s.gp == null ? '—' : s.gp) + '。' })
      ]));
    }

    // A+（90 分）需要的分數
    var t = RK.targetRequirement(g.items, 90);
    if (t && !t.error) {
      var tt, tc;
      if (t.status === 'achieved') { tt = 'A+（90 分）：目前已達標。'; tc = 'achieved'; }
      else if (t.status === 'needed') { tt = 'A+（90 分）：剩餘項目平均需要 ' + t.neededAvg + ' 分。'; tc = 'needed'; }
      else { tt = 'A+（90 分）：即使剩餘項目都 100 分也無法達到。'; tc = 'impossible'; }
      box.appendChild(el('div', { className: 'result ' + tc, role: 'status' }, [iconEl('info'), el('span', { text: tt })]));
    }

    // 無法及格：停修方向（不判斷是否符合條件）
    if (s.status === 'impossible') {
      box.appendChild(el('div', { className: 'result failed', role: 'status' }, [iconEl('alert'), el('span', { text: RK.WITHDRAW_ADVICE })]));
    }
  }

  /** 各科摘要表 */
  function renderSummary() {
    var tbody = document.getElementById('gb-summary');
    tbody.textContent = '';
    if (S.courses.length === 0) {
      tbody.appendChild(el('tr', {}, [el('td', { colspan: '6', className: 'empty', text: '尚未新增課程。' })]));
      return;
    }
    S.courses.forEach(function (c) {
      var s = summaryOf(c);
      var status;
      if (s.error) status = '設定有誤';
      else if (!s.hasScores) status = '尚未輸入';
      else if (s.status === 'achieved') status = '已達及格';
      else if (s.status === 'needed') status = '需要 ' + s.neededAvg + ' 分';
      else status = '無法及格';
      tbody.appendChild(el('tr', {}, [
        el('td', { text: c.name }),
        el('td', { className: 'num', text: String(s.credits) }),
        el('td', { className: 'num', text: s.currentAvg == null ? '—' : String(s.currentAvg) }),
        el('td', { text: status }),
        el('td', { text: s.letter || '—' }),
        el('td', { className: 'num', text: s.gp == null ? '—' : String(s.gp) })
      ]));
    });
  }

  /** GPA：只計已有最終成績的課程，可依學期篩選，並與門檻比對 */
  function renderGpa() {
    var box = document.getElementById('gpa-result');
    if (!box) return;
    box.textContent = '';
    var pool = S.courses.filter(function (c) { return !gpaTerm || c.term === gpaTerm; });
    var sums = pool.map(function (c) { return { s: summaryOf(c), c: c }; });
    var items = sums.filter(function (x) { return x.s.final != null; })
      .map(function (x) { return { score: x.s.final, credits: x.s.credits }; });
    var pending = sums.length - items.length;
    var g = GPA.gpaOf(items, scaleOf());
    if (g.gpa == null) {
      box.appendChild(el('div', { className: 'result no_data', role: 'status' }, [iconEl('info'), el('span', { text: '尚無已完成的最終成績，無法計算 GPA。' })]));
    } else {
      var th = thresholdOf();
      var m = GPA.meetsThreshold(g.gpa, th);
      var msg = 'GPA ' + g.gpa + '（已計入 ' + g.count + ' 科，學分 ' + g.credits + '）。';
      msg += m.ok
        ? ' 已達到門檻 ' + th + '（示範）。'
        : ' 未達門檻 ' + th + '（示範），差 ' + Math.abs(m.diff) + '。';
      box.appendChild(el('div', { className: 'result ' + (m.ok ? 'safe' : 'watch'), role: 'status' }, [
        iconEl(m.ok ? 'check' : 'alert'), el('span', { text: msg })
      ]));
    }
    if (pending > 0) {
      box.appendChild(el('p', { className: 'hint', text: pending + ' 科尚未完成所有成績項目，未計入 GPA。' }));
    }
  }

  /** 等第對照表（可修改；儲存前會檢查） */
  function renderScaleRows() {
    var tbody = document.getElementById('gpa-scale');
    tbody.textContent = '';
    scaleOf().forEach(function (row) {
      var letterIn = el('input', { className: 'num', type: 'text', value: row.letter, maxlength: '4', 'aria-label': '等第' });
      var minIn = el('input', { className: 'num', type: 'number', min: '0', max: '100', step: '1', value: String(row.min), 'aria-label': row.letter + ' 分數下限' });
      var gpIn = el('input', { className: 'num', type: 'number', min: '0', max: '10', step: '0.1', value: String(row.gp), 'aria-label': row.letter + ' 積點' });
      var onChange = function () { saveScale(tbody); };
      letterIn.addEventListener('change', onChange);
      minIn.addEventListener('change', onChange);
      gpIn.addEventListener('change', onChange);
      tbody.appendChild(el('tr', {}, [
        el('td', {}, [letterIn]),
        el('td', { className: 'num' }, [minIn]),
        el('td', { className: 'num' }, [gpIn])
      ]));
    });
  }

  /** 讀取對照表列並儲存 */
  function saveScale(tbody) {
    var inputs = tbody.querySelectorAll('tr');
    var rows = [];
    for (var i = 0; i < inputs.length; i++) {
      var tds = inputs[i].querySelectorAll('input');
      rows.push({ letter: tds[0].value, min: tds[1].value, gp: tds[2].value });
    }
    var res = GPA.normalizeScale(rows);
    var msg = document.getElementById('gpa-msg');
    if (res.error) { setMsg(msg, res.error, true); return; }
    S.settings.gpaScale = res.value;
    S.saveSettings();
    setMsg(msg, '已儲存等第對照表。');
    renderDerived();
  }

  /** 策略性棄保模擬 */
  function renderSim() {
    var box = document.getElementById('sim-result');
    var tbody = document.getElementById('sim-rows');
    if (!box || !tbody) return;
    box.textContent = '';
    tbody.textContent = '';
    var list = S.courses.map(function (c) {
      var v = S.courseView(c);
      return { name: c.name, credits: v.credits, category: v.category, grades: c.grades };
    });
    var r = ST.dropSimulation(list, scaleOf());
    if (r.rows.length === 0) {
      box.appendChild(el('div', { className: 'empty', text: '尚無足夠成績可以模擬，請先在上方輸入各科成績。' }));
      return;
    }
    var head = '目前 GPA 估算 ' + (r.baseGpa == null ? '—' : r.baseGpa) + '（以已輸入項目的平均估算）';
    if (r.unscoredCount > 0) head += '；另有 ' + r.unscoredCount + ' 科尚未輸入成績，未納入模擬。';
    box.appendChild(el('p', { className: 'msg', text: head }));
    r.rows.forEach(function (row, i) {
      tbody.appendChild(el('tr', {}, [
        el('td', { className: 'num', text: String(i + 1) }),
        el('td', { text: row.name }),
        el('td', { className: 'num', text: String(row.credits) }),
        el('td', { className: 'num', text: String(row.score) }),
        el('td', { text: PRIORITY_TEXT[row.priority] }),
        el('td', { className: 'num', text: row.gpaIfDropped == null ? '—' : String(row.gpaIfDropped) }),
        el('td', { className: 'num', text: row.deltaGpa == null ? '—' : String(row.deltaGpa) })
      ]));
    });
    box.appendChild(el('p', { className: 'hint', text: '保住順序：優先度高（必修或 3 學分以上）→ 學分多 → 目前分數低的課先保住。擋修關係目前沒有資料。' }));
  }

  /** 重畫整個「各科成績」頁（課程清單變動時呼叫） */
  function render() {
    if (!ready) return;
    renderSelect();
    renderRows();
    renderScaleRows();
    renderDerived();
    renderTermOptions();
  }

  /** GPA 學期篩選選單：只列出課程實際用到的學期 */
  function renderTermOptions() {
    var sel = document.getElementById('gpa-term');
    if (!sel) return;
    var terms = [];
    S.courses.forEach(function (c) { if (c.term && terms.indexOf(c.term) === -1) terms.push(c.term); });
    terms.sort();
    sel.textContent = '';
    sel.appendChild(el('option', { value: '', text: '全部學期' }));
    terms.forEach(function (t) { sel.appendChild(el('option', { value: t, text: t })); });
    if (gpaTerm && terms.indexOf(gpaTerm) === -1) gpaTerm = '';
    sel.value = gpaTerm;
  }

  function init() {
    if (!GC || !RK || !CG || !GPA || !ST) return;

    document.getElementById('gb-course').addEventListener('change', function (e) {
      selected = Number(e.target.value) || 0;
      renderRows();
      renderCourseResult();
    });

    document.getElementById('gb-pass').addEventListener('input', function (e) {
      var c = S.courses[selected];
      if (!c) return;
      gradesOf(c).passLine = e.target.value;
      persist();
    });

    document.getElementById('gb-add').addEventListener('click', function () {
      var c = S.courses[selected];
      if (!c) return;
      gradesOf(c).items.push({ name: '新項目', weight: 0, score: '' });
      persist();
      renderRows();
    });

    document.getElementById('gpa-term').addEventListener('change', function (e) {
      gpaTerm = e.target.value;
      renderGpa();
    });

    var th = document.getElementById('gpa-threshold');
    th.value = String(thresholdOf());
    th.addEventListener('change', function () {
      var v = Number(th.value);
      var msg = document.getElementById('gpa-msg');
      if (th.value === '' || !isFinite(v) || v < 0 || v > 10) { setMsg(msg, 'GPA 門檻必須介於 0–10', true); return; }
      S.settings.gpaThreshold = v;
      S.saveSettings();
      setMsg(msg, '已儲存 GPA 門檻。');
      renderGpa();
    });

    document.getElementById('gpa-reset').addEventListener('click', function () {
      S.settings.gpaScale = null;
      S.saveSettings();
      setMsg(document.getElementById('gpa-msg'), '已恢復示範對照表。');
      renderScaleRows();
      renderDerived();
    });

    ready = true;
    render();
  }

  App.ui.gradebook = { init: init, render: render };
})(window.App);
