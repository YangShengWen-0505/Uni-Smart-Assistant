/*
 * 教學與示範影片框
 *
 * 每次開啟網站都會先跳出；可勾選「不再顯示教學與示範」，或按「跳過新手教學」略過本次。
 * 所有影片都播完後，「跳過新手教學」會變成「確認」。
 *
 * 影片不是 MP4 檔，而是以程式即時繪製的示範畫面。畫面的外觀與文字沿用真實頁面的版型與 CSS class（app.css），
 * 數字與文字由 core/*.js 的同一套函式計算，資料來自 core/sample.js 的範例（側欄的四個範例按鈕）。
 * 因此影片中的每個數字，載入同一個範例後，真實網站都會顯示相同的結果。
 *
 * 結構：前導教學 → 快要被當（範例 A）→ 成績設定 → 要拿書卷獎（範例 B）→ 修課與學期規劃（範例 A）
 *       → 成績中位數（範例 C）→ 各科成績、GPA 與棄保模擬（範例 B）→ 設定與重新播放
 *
 * 對外介面：window.Tutorial.start(onClosed)、open()、close()、seek(場景, 毫秒)、isHidden()
 */
(function (root) {
  'use strict';

  var KEY_HIDE = 'smart-assistant:tutorial:hide';
  var SPEED = 1.5;     // 播放速度倍率（1 = 原速）；字幕、游標與各段都會等比加快
  var MOVE_MS = 700;   // 游標移動時間
  var PRESS_MS = 350;  // 點擊的漣漪時間

  /** 側欄功能（順序與真實側欄相同；data-tab 對應 index.html） */
  var NAV = ['總覽', '修課', '成績', '通識', '畢業', '規劃', '設定'];
  var NAV_ICON = ['chart', 'book', 'alert', 'grid', 'star', 'calendar', 'building'];
  /** 各頁面的標題（與真實頁面的第一個 h2 相同） */
  var NAV_TITLE = ['畢業進度', '已選課程', '及格線與成績項目', '通識領域', '畢業條件檢查', '下學期規劃建議', '入學學年與年級'];
  var NAV_DESC = [
    '總覽：總學分、畢業進度、各類別學分、每學期學分與提醒',
    '修課：依學年學期新增與刪除課程，並可查看學期規劃',
    '成績：及格風險、目標與方案比較，以及各科成績與 GPA',
    '通識：依通識架構檢查各大類、領域與學門是否達標',
    '畢業：逐項檢查總學分、類別目標與通識架構',
    '規劃：依剩餘學分，建議下學期優先修哪些類別',
    '設定：入學學年、學分目標、學期上下限、風險門檻與 GPA 門檻'
  ];
  var GRADE_SUB = ['及格風險', '目標與方案', '各科成績'];
  var COURSE_SUB = ['已選課程', '學期規劃'];

  /** 側欄的四個範例按鈕（順序與 index.html 的 #sample-group 相同，title 為真實按鈕的提示文字） */
  var SAMPLES = [
    { p: 'D', label: '極端範例的大學生', title: '沒有選修學分、有課尚未排入學期，總覽會出現提醒' },
    { p: 'A', label: '快要被當的大學生', title: '期中偏低，查看風險預警與各項目需要的分數' },
    { p: 'C', label: '成績中位數的大學生', title: '查看四年規劃與各學期學分' },
    { p: 'B', label: '要拿書卷獎的大學生', title: '查看目標分數與方案比較' }
  ];
  var SAMPLE_NAME = { A: '快要被當的大學生', B: '要拿書卷獎的大學生', C: '成績中位數的大學生', D: '極端範例的大學生' };

  /** 章節：教學（tutorial）與三段角色示範（demo） */
  var CHAPTERS = [
    { kind: 'tutorial', label: '前導教學', short: '前導' },
    { kind: 'demo', n: 1, label: '快要被當的大學生', short: '快要被當' },
    { kind: 'tutorial', label: '成績設定：權重與及格線', short: '成績設定' },
    { kind: 'demo', n: 2, label: '要拿書卷獎的大學生', short: '要拿書卷獎' },
    { kind: 'tutorial', label: '修課、學期規劃與上下限', short: '修課與規劃' },
    { kind: 'demo', n: 3, label: '成績中位數的大學生', short: '成績中位數' },
    { kind: 'tutorial', label: '各科成績、GPA 與棄保模擬', short: '各科與 GPA' },
    { kind: 'tutorial', label: '設定與重新播放', short: '設定' }
  ];

  var RISK_ICON = { safe: 'check', achieved: 'check', watch: 'alert', danger: 'alert', failed: 'x', invalid: 'x', no_data: 'info' };
  var PRIORITY_TEXT = { high: '高', mid: '中', low: '低' };

  var CURSOR_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
    '<path d="M3 2 L3 19 L7.5 14.8 L10.4 21.2 L13.2 20 L10.4 13.7 L16.5 13.7 Z" fill="#221B17" stroke="#FFF9F1" stroke-width="1.4" stroke-linejoin="round"/></svg>';

  var CSS = [
    '.tut-overlay{position:fixed;inset:0;z-index:120;background:rgba(34,27,23,.55);display:flex;align-items:center;justify-content:center;padding:12px;}',
    '.tut-overlay[hidden]{display:none!important;}',
    '.tut-card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius-card);width:100%;max-width:960px;max-height:calc(100vh - 24px);overflow-y:auto;padding:16px 16px 12px;box-shadow:0 18px 48px rgba(34,27,23,.25);font-family:var(--font);color:var(--text);}',
    '.tut-eyebrow{font-size:.8rem;color:var(--muted);font-weight:700;letter-spacing:.02em;}',
    '.tut-title{font-size:1.1rem;font-weight:800;letter-spacing:-.01em;margin:2px 0 8px;}',
    '.tut-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;}',
    '.tut-chip{border:1px solid var(--border);background:var(--paper,#FFFCF7);color:var(--muted);border-radius:999px;padding:3px 11px;font:inherit;font-size:.8rem;cursor:pointer;}',
    '.tut-chip[aria-current="step"]{background:var(--primary);color:var(--on-primary);border-color:var(--primary);}',
    '.tut-stage{position:relative;height:clamp(330px,min(60vw,62vh),520px);background:var(--bg);border:1px solid var(--border);border-radius:var(--radius-card);overflow:hidden;}',
    /* 畫面框：與真實頁面相同的側欄與內容區，整個框不接受滑鼠操作 */
    '.tut-win{position:absolute;left:0;right:0;top:0;bottom:76px;display:flex;pointer-events:none;overflow:hidden;}',
    '.tut-side{width:172px;flex:0 0 auto;background:var(--nav);color:var(--nav-text);padding:10px 10px;display:flex;flex-direction:column;gap:1px;overflow:hidden;}',
    '.tut-brand{font-weight:800;color:#FFF9F1;padding:0 8px 4px;font-size:.86rem;line-height:1.3;}',
    '.tut-side .side-nav{display:flex;flex-direction:column;gap:1px;}',
    '.tut-side .side-nav button{font-size:.78rem;padding:2px 8px;}',
    '.tut-side .side-nav .icon{width:16px;height:16px;}',
    '.tut-sbtn{display:flex;align-items:center;gap:8px;width:100%;margin-top:2px;border:1px dashed rgba(237,230,220,.35);background:transparent;color:var(--nav-text);border-radius:8px;padding:2px 6px;font:inherit;font-size:.72rem;text-align:left;white-space:nowrap;overflow:hidden;}',
    '.tut-sbtn.on{background:rgba(201,147,73,.28);border-style:solid;border-color:var(--accent);color:#FFF9F1;}',
    '.tut-sbtn .icon{width:14px;height:14px;flex:0 0 auto;opacity:.85;}',
    '.tut-main{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;padding:10px 14px 0;background:var(--bg);}',
    '.tut-note{font-size:.76rem;color:var(--muted);margin:0 0 6px;min-height:1.1em;}',
    '.tut-body{position:relative;flex:1 1 auto;min-height:0;overflow:hidden;padding-bottom:10px;}',
    '.tut-body .sub-nav{margin:0 0 8px;gap:5px;}',
    '.tut-body .sub-nav button{font-size:.76rem;padding:3px 10px;}',
    '.tut-body .card{padding:10px 12px;margin-bottom:8px;}',
    '.tut-body .card h2{font-size:.92rem;}',
    '.tut-body .card-title-sm{font-size:.86rem;margin:8px 0 2px;}',
    '.tut-body .hint{font-size:.78rem;margin:0 0 6px;}',
    '.tut-body .msg{font-size:.78rem;margin:4px 0 0;min-height:0;}',
    '.tut-body .result{padding:5px 9px;margin:4px 0;font-size:.78rem;line-height:1.45;}',
    '.tut-body .tbars{gap:5px;margin-top:6px;}',
    '.tut-body .tbar{font-size:.8rem;}',
    '.tut-body .stat-grid{gap:6px;}',
    '.tut-body .stat{padding:6px 8px;}',
    '.tut-body .stat-value{font-size:1.1rem;}',
    '.tut-body .stat-label,.tut-body .stat-note{font-size:.72rem;}',
    '.tut-body .total{font-size:.9rem;margin:4px 0 6px;}',
    '.tut-body .progress{height:8px;}',
    '.tut-body .cat-row{grid-template-columns:52px 1fr 120px;gap:8px;padding:3px 0;font-size:.78rem;}',
    '.tut-body .cat-num{font-size:.78rem;}',
    '.tut-body .term-grid{gap:6px;margin-top:6px;}',
    '.tut-body .term-box{min-height:0;padding:5px 8px;font-size:.74rem;}',
    '.tut-body .term-table{font-size:.78rem;gap:5px;}',
    '.tut-body .term-table input.num{height:24px;}',
    '.tut-body .term-box.over{border-color:var(--danger);}',
    '.tut-body .tag{font-size:.7rem;padding:1px 7px;}',
    '.tut-body .badge{font-size:.74rem;}',
    '.tut-body table{font-size:.76rem;width:100%;border-collapse:collapse;}',
    '.tut-body th,.tut-body td{padding:3px 6px;}',
    '.tut-body input,.tut-body select{height:26px;padding:2px 6px;font-size:.78rem;line-height:1.2;}',
    '.tut-body input.name{width:120px;}',
    '.tut-body input.num{width:64px;}',
    '.tut-body input.score-input{width:64px;}',
    '.tut-body label{font-size:.76rem;}',
    '.tut-body .btn{font-size:.76rem;height:26px;padding:0 10px;}',
    '.tut-body .btn.small{height:24px;padding:0 9px;}',
    '.tut-body .row{gap:8px;margin:0 0 4px;}',
    '.tut-body .onboard-actions{display:none;}',
    '.tut-srow{border:1px solid var(--border);border-radius:10px;padding:6px 10px;margin-bottom:6px;background:#FFFFFF;}',
    '.tut-srow.on{border-color:var(--accent);box-shadow:0 0 0 2px rgba(201,147,73,.22);}',
    '.tut-srow b{font-size:.86rem;}',
    '.tut-srow .hint{margin:0;}',
    '.tut-modal{position:absolute;inset:0;z-index:4;background:rgba(34,27,23,.45);display:flex;align-items:center;justify-content:center;padding:10px;}',
    '.tut-modal[hidden]{display:none;}',
    '.tut-modal .onboard-card{max-width:520px;width:100%;padding:12px 14px;font-size:.78rem;}',
    '.tut-modal .onboard-card h2{font-size:.95rem;margin:0 0 6px;}',
    '.tut-modal .onboard-card form.row>label{flex:1 1 150px;}',
    '.tut-modal .onboard-card select,.tut-modal .onboard-card input{width:100%;height:26px;font-size:.78rem;line-height:1.2;}',
    '.tut-modal .onboard-card input.num{width:100%;}',
    '.tut-cursor{position:absolute;left:0;top:0;width:24px;height:24px;pointer-events:none;z-index:5;will-change:transform;}',
    '.tut-cursor::after{content:"";position:absolute;left:-10px;top:-10px;width:20px;height:20px;border-radius:50%;border:2px solid var(--accent);opacity:0;transform:scale(.4);}',
    '.tut-cursor.pressed::after{animation:tut-ripple .35s ease-out;}',
    '@keyframes tut-ripple{from{opacity:1;transform:scale(.4);}to{opacity:0;transform:scale(1.6);}}',
    '.tut-caption{position:absolute;left:0;right:0;bottom:0;height:76px;display:flex;align-items:center;padding:8px 18px;background:var(--primary);color:#FFF9F1;font-size:14.5px;line-height:1.55;overflow:hidden;}',
    '.tut-controls{display:flex;align-items:center;gap:8px;margin-top:10px;flex-wrap:wrap;}',
    '.tut-progress{flex:1 1 200px;height:8px;background:var(--track);border-radius:999px;overflow:hidden;}',
    '.tut-progress > div{height:100%;width:0;background:var(--accent);}',
    '.tut-time{font-variant-numeric:tabular-nums;color:var(--muted);font-size:.85rem;min-width:96px;text-align:right;}',
    '.tut-btn{border:1px solid var(--border);background:var(--card);color:var(--text);border-radius:var(--radius-ctl);height:36px;padding:0 14px;font:inherit;font-size:.9rem;font-weight:700;cursor:pointer;white-space:nowrap;}',
    '.tut-btn:hover{border-color:var(--muted);}',
    '.tut-btn.primary{background:var(--primary);color:var(--on-primary);border-color:var(--primary);}',
    '.tut-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:12px;padding-top:10px;border-top:1px solid var(--border);flex-wrap:wrap;}',
    '.tut-check{display:inline-flex;align-items:center;gap:8px;font-size:.9rem;color:var(--muted);cursor:pointer;white-space:nowrap;flex:0 0 auto;}',
    '.tut-overlay label.tut-check{flex-direction:row;}',
    '.tut-overlay .tut-check input{display:inline-block;width:16px;height:16px;margin:0;accent-color:var(--primary);}',
    /* 真實側欄的「教學與示範」與範例按鈕（index.html 的 .tut-open） */
    '.tut-open{display:flex;align-items:center;gap:10px;width:100%;margin-top:8px;border:1px dashed rgba(237,230,220,.35);background:transparent;color:var(--nav-text);border-radius:0 var(--radius-ctl) var(--radius-ctl) 0;padding:9px 12px 9px 11px;font:inherit;font-size:.93rem;cursor:pointer;text-align:left;}',
    '.tut-open:hover{background:rgba(255,249,241,.07);}',
    '.tut-open .icon{width:18px;height:18px;flex:0 0 auto;opacity:.85;}',
    '@media (max-width:860px){.tut-open{width:auto;margin:0 0 0 6px;border-radius:999px;display:inline-flex;vertical-align:middle;}}',
    '@media (max-width:600px){.tut-win{flex-direction:column;}.tut-side{width:auto;flex-direction:row;flex-wrap:wrap;align-items:center;gap:4px;padding:6px 8px;}.tut-brand{display:none;}.tut-side .side-nav{flex-direction:row;flex-wrap:wrap;}.tut-side .side-nav button{padding:3px 7px;font-size:.74rem;}.tut-sbtn{width:auto;margin:0;padding:3px 7px;font-size:.7rem;}.tut-main{padding:6px 8px 0;}.tut-stage{height:540px;}.tut-caption{font-size:13px;height:90px;}.tut-win{bottom:90px;}.tut-body .term-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}'
  ].join('\n');

  // ---------- 小工具 ----------
  function h(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    return n;
  }
  function kids(parent, list) {
    list.forEach(function (c) { if (c) parent.appendChild(c); });
    return parent;
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function fmt(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    s = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }
  /** 打字效果：start 之後每 per 毫秒多一個字 */
  function typed(str, start, t, per) {
    return str.slice(0, clamp(Math.floor((t - start) / per), 0, str.length));
  }
  function tbtn(text, cls) {
    var b = h('button', cls || 'tut-btn', text);
    b.type = 'button';
    return b;
  }
  function isHiddenFlag() {
    try { return localStorage.getItem(KEY_HIDE) === '1'; } catch (e) { return false; }
  }
  function setHiddenFlag(on) {
    try {
      if (on) localStorage.setItem(KEY_HIDE, '1');
      else localStorage.removeItem(KEY_HIDE);
    } catch (e) { /* 無法儲存時，本次仍可關閉 */ }
  }
  function injectCss() {
    if (document.getElementById('tut-style')) return;
    var s = h('style');
    s.id = 'tut-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  // ---------- 與真實頁面相同的元件（沿用 app.css 的 class） ----------

  function icon(name) {
    var w = h('span');
    w.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + name + '"/></svg>';
    return w.firstChild;
  }
  /** 結果列（.result）：狀態色、圖示與文字 */
  function resultBox(cls, iconName, text) {
    var d = h('div', 'result ' + cls);
    d.setAttribute('role', 'status');
    kids(d, [icon(iconName), h('span', null, text)]);
    return d;
  }
  function cardEl(title, hint) {
    var c = h('div', 'card');
    c.appendChild(h('h2', null, title));
    if (hint) c.appendChild(h('p', 'hint', hint));
    return c;
  }
  function inputEl(o) {
    var i = document.createElement('input');
    i.type = o.type || 'number';
    i.className = o.cls || 'num';
    i.value = o.value === undefined || o.value === null ? '' : String(o.value);
    if (o.ph) i.placeholder = o.ph;
    if (o.label) i.setAttribute('aria-label', o.label);
    i.readOnly = true;
    i.tabIndex = -1;
    return i;
  }
  function setIn(i, v) {
    i.value = v === undefined || v === null ? '' : String(v);
  }
  function selectEl(options, value) {
    var s = h('select');
    options.forEach(function (o) {
      var op = h('option', null, o.text);
      op.value = o.value;
      s.appendChild(op);
    });
    s.value = value;
    s.tabIndex = -1;
    return s;
  }
  function btnEl(text, cls) {
    var b = h('button', cls || 'btn', text);
    b.type = 'button';
    b.tabIndex = -1;
    return b;
  }
  function labelWith(text, control) {
    var lb = h('label');
    lb.appendChild(document.createTextNode(text));
    lb.appendChild(control);
    return lb;
  }
  function thead(cols) {
    var t = h('thead');
    var tr = h('tr');
    cols.forEach(function (c) { tr.appendChild(h('th', c[1] ? 'num' : null, c[0])); });
    t.appendChild(tr);
    return t;
  }
  function td(node, num) {
    var c = h('td', num ? 'num' : null);
    if (typeof node === 'string') c.textContent = node;
    else if (node) c.appendChild(node);
    return c;
  }
  function tbarRow(label, percent, detail) {
    var HC = root.HealthCore;
    return kids(h('div', 'tbar'), [
      h('span', 'tbar-label', label),
      (function () { var b = h('span', 'tbar-bar', HC.barText(percent)); b.setAttribute('aria-hidden', 'true'); return b; })(),
      h('span', 'tbar-text', percent + '%　' + detail)
    ]);
  }
  /** 一列區塊（.tbar）的文字長條圖與條形 */
  function progressBar(percent) {
    var p = h('div', 'progress');
    p.appendChild(h('span'));
    p.firstChild.style.width = percent + '%';
    return p;
  }
  function aPlusLine(t) {
    var txt, cls;
    if (t.status === 'achieved') { txt = 'A+（90 分）：目前已達標。'; cls = 'achieved'; }
    else if (t.status === 'needed') { txt = 'A+（90 分）：剩餘項目平均需要 ' + t.neededAvg + ' 分。'; cls = 'needed'; }
    else { txt = 'A+（90 分）：即使剩餘項目都 100 分也無法達到。'; cls = 'impossible'; }
    return resultBox(cls, 'info', txt);
  }

  // ---------- 畫面框（側欄、子功能表、內容區、對話框） ----------

  function buildShell(stage) {
    var win = h('div', 'tut-win');
    var side = h('div', 'tut-side');
    var nav = h('nav', 'side-nav');
    nav.setAttribute('aria-label', '功能選單');
    var navBtns = NAV.map(function (name, i) {
      var b = h('button');
      b.type = 'button';
      kids(b, [icon(NAV_ICON[i]), h('span', null, name)]);
      nav.appendChild(b);
      return b;
    });
    var sg = h('div', 'tut-sgroup');
    var sampleBtns = SAMPLES.map(function (s) {
      var b = tbtn('', 'tut-sbtn');
      b.appendChild(h('span', null, s.label));
      sg.appendChild(b);
      return b;
    });
    var info = tbtn('', 'tut-open');
    kids(info, [icon('info'), h('span', null, '教學與示範')]);
    kids(side, [h('div', 'tut-brand', '大學生智慧管理助手'), nav, sg, info]);

    var main = h('div', 'tut-main');
    var note = h('p', 'tut-note');
    var sub = h('nav', 'sub-nav');
    sub.setAttribute('aria-label', '子功能選單');
    sub.hidden = true;
    var body = h('div', 'tut-body');
    var modal = h('div', 'tut-modal');
    modal.hidden = true;
    kids(main, [note, sub, body]);
    kids(win, [side, main, modal]);
    stage.insertBefore(win, stage.querySelector('.tut-cursor'));

    return {
      body: body,
      modal: modal,
      navBtns: navBtns,
      sampleBtns: sampleBtns,
      infoBtn: info,
      setPage: function (i) {
        navBtns.forEach(function (b, k) {
          if (k === i) b.setAttribute('aria-current', 'page');
          else b.removeAttribute('aria-current');
        });
      },
      /** 子功能表（修課、成績）；list 為空時隱藏 */
      setSub: function (list, active) {
        sub.textContent = '';
        if (!list || list.length === 0) { sub.hidden = true; return []; }
        sub.hidden = false;
        return list.map(function (t, k) {
          var b = h('button', null, t);
          b.type = 'button';
          b.tabIndex = -1;
          if (k === active) b.setAttribute('aria-current', 'page');
          sub.appendChild(b);
          return b;
        });
      },
      setSample: function (p) {
        note.textContent = p ? '對照範例：' + SAMPLE_NAME[p] + '（側欄按鈕可載入，會取代目前的資料）' : '';
      }
    };
  }

  /** 依時間將內容區平滑捲動到 y（a 到 b 毫秒之間） */
  function scrollBody(body, y, t, a, b) {
    var max = Math.max(0, body.scrollHeight - body.clientHeight);
    var p = clamp((t - a) / (b - a), 0, 1);
    var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
    body.scrollTop = clamp(y, 0, max) * e;
  }

  // ---------- 範例資料：與真實網站使用同一組核心函式 ----------

  var NOW = null;
  var SCALE = null;

  function exOf(p) { return root.SampleCore.buildExample(p, NOW); }
  function scaleOf(ex) { return ex.settings.gpaScale || root.GpaCore.DEFAULT_SCALE; }
  function cloneItems(list) { return list.map(function (x) { return Object.assign({}, x); }); }
  function viewOf(ex, c) { return root.LookupCore.resolveCourse(c, ex.settings); }
  function limitsOf(ex) { return Object.assign({}, ex.settings.semesterLimits || {}); }
  function ctxOf(ex) { return { settings: ex.settings, grade: ex.settings.profileGrade }; }
  function thresholdsOf(ex) {
    return { watch: Number(ex.settings.riskWatch), danger: Number(ex.settings.riskDanger) };
  }
  function sumCredits(ex, list) {
    return list.reduce(function (n, c) { return n + (Number(viewOf(ex, c).credits) || 0); }, 0);
  }
  function courseSummary(ex, c, scale) {
    return root.CourseGradeCore.summarize({ name: c.name, credits: viewOf(ex, c).credits, grades: c.grades }, scale);
  }
  function analyzeOf(ex, courses) {
    var GE = root.GeneralEdCore;
    return root.AnalysisCore.analyze(courses, {
      settings: ex.settings,
      grade: ex.settings.profileGrade,
      limit: limitsOf(ex),
      gradCredits: ex.settings.gradCredits || null,
      domains: Object.keys(GE.LABELS).sort().map(function (code) { return { code: code, label: GE.LABELS[code] }; })
    });
  }
  function generalOf(ex, courses) {
    return root.GeneralEdCore.summarize(courses.map(function (c) {
      return { name: c.name, credits: viewOf(ex, c).credits, domainCodes: c.domainCodes || [] };
    }));
  }

  /** 風險（成績頁「及格風險」）的結果列，與 frontend/js/ui/risk.js 相同 */
  function renderRisk(box, ex, items, pass) {
    var RK = root.RiskCore;
    var r = RK.assessRisk(items, pass, thresholdsOf(ex));
    box.textContent = '';
    box.appendChild(resultBox(r.level, RISK_ICON[r.level] || 'info', r.message));
    var adv = RK.withdrawalAdvice(r.level);
    if (adv) box.appendChild(resultBox('failed', 'alert', adv));
    if (r.level !== 'invalid' && r.level !== 'no_data') {
      var t = RK.targetRequirement(items, 90);
      if (t && !t.error) box.appendChild(aPlusLine(t));
    }
  }

  /** 成績項目表：及格線、表格與按鈕（與成績頁相同） */
  function gradeTable(items, pass) {
    var wrap = h('div');
    wrap.appendChild(h('p', 'hint', '權重加總不可超過 100%。'));
    var pin = inputEl({ cls: 'num', value: pass, label: '及格線' });
    wrap.appendChild(kids(h('form', 'row'), [labelWith('及格線', pin)]));
    var tw = h('div');
    tw.style.marginTop = '6px';
    var table = h('table');
    table.appendChild(thead([['項目'], ['權重 %', true], ['分數（可留空）', true], ['']]));
    var tb = h('tbody');
    var rows = items.map(function (it) {
      var n = inputEl({ type: 'text', cls: 'name', value: it.name, label: '項目名稱' });
      var w = inputEl({ cls: 'num', value: it.weight, label: '權重' });
      var s = inputEl({ cls: 'score-input', value: it.score, ph: '未輸入', label: '分數' });
      var del = btnEl('刪除', 'btn danger small');
      var tr = h('tr');
      kids(tr, [td(n), td(w, true), td(s, true), td(del)]);
      tb.appendChild(tr);
      return { w: w, s: s, n: n, row: tr };
    });
    table.appendChild(tb);
    tw.appendChild(table);
    wrap.appendChild(tw);
    var bt = h('div');
    bt.style.cssText = 'margin-top:6px;display:flex;gap:8px;flex-wrap:wrap';
    kids(bt, [btnEl('＋ 新增項目', 'btn ghost small'), btnEl('計算所需分數', 'btn small')]);
    wrap.appendChild(bt);
    return { wrap: wrap, rows: rows, pass: pin };
  }

  /** 目標方案比較（與 frontend/js/ui/target.js 相同的文字） */
  function schemeResults(ex) {
    var t = ex.target;
    var schemes = t.schemeNames.map(function (name, j) {
      return {
        name: name,
        items: t.items.map(function (it) { return { name: it.name, weight: it.weight, score: it.scores[j] }; })
      };
    });
    return root.TargetCore.compareSchemes(schemes, t.target);
  }
  function renderSchemeResults(box, compared) {
    var TC = root.TargetCore;
    var easiest = TC.easiestSchemes(compared.results);
    box.textContent = '';
    compared.results.forEach(function (r) {
      var text, cls, ic, badge = null;
      if (r.error) { text = r.name + '：設定有誤，' + r.error; cls = 'impossible'; ic = 'x'; }
      else if (r.status === 'achieved') { text = r.name + '：目前已取得 ' + r.earned + ' 分，已達目標。'; cls = 'achieved'; ic = 'check'; }
      else if (r.status === 'needed') {
        text = r.name + '：剩餘項目平均需要 ' + r.neededAvg + ' 分（已取得 ' + r.earned + ' 分，剩餘權重 ' + r.remainingWeight + '%）';
        if (easiest.indexOf(r.name) !== -1) badge = kids(h('span', 'badge'), [icon('star'), h('span', null, '最省力')]);
        cls = 'needed'; ic = 'alert';
      } else { text = r.name + '：即使剩餘項目都拿 100 分，仍無法達到目標（目前 ' + r.earned + ' 分）。'; cls = 'impossible'; ic = 'x'; }
      var content = h('span', null, text);
      if (badge) content.appendChild(badge);
      box.appendChild(kids(h('div', 'result ' + cls), [icon(ic), content]));
    });
  }

  /** 課程的成績結果（與 frontend/js/ui/gradebook.js 的 renderCourseResult 相同） */
  function courseResultNodes(ex, c, scale) {
    var out = [];
    var g = c.grades;
    var err = root.GradeCore.validateGrades(g.items, g.passLine);
    if (err) return [resultBox('invalid', 'x', err)];
    var s = courseSummary(ex, c, scale);
    if (!s.hasScores) return [resultBox('no_data', 'info', '尚未輸入任何分數。')];
    var pass = Number(g.passLine);
    var text, cls, ic;
    if (s.status === 'achieved') { text = '目前加權已達 ' + s.earned + ' 分，已達及格線 ' + pass + ' 分。'; cls = 'achieved'; ic = 'check'; }
    else if (s.status === 'needed') { text = '目前已取得 ' + s.earned + ' 分（剩餘權重 ' + s.remainingWeight + '%）。剩餘項目平均需要 ' + s.neededAvg + ' 分以上才能及格（及格線 ' + pass + '）。'; cls = 'needed'; ic = 'alert'; }
    else { text = '即使剩餘項目都拿 100 分，仍無法達到及格線 ' + pass + ' 分（目前 ' + s.earned + ' 分）。'; cls = 'impossible'; ic = 'x'; }
    out.push(resultBox(cls, ic, text));
    if (s.final != null) {
      out.push(resultBox('achieved', 'check', '最終成績 ' + s.final + ' 分，等第 ' + (s.letter || '—') + '，積點 ' + (s.gp == null ? '—' : s.gp) + '。'));
    }
    var t = root.RiskCore.targetRequirement(g.items, 90);
    if (t && !t.error) out.push(aPlusLine(t));
    if (s.status === 'impossible') out.push(resultBox('failed', 'alert', root.RiskCore.WITHDRAW_ADVICE));
    return out;
  }

  // ---------- 場景：修課與學期規劃（與 frontend/js/ui/courses.js、planner.js 相同） ----------

  function courseRow(ex, c) {
    var GE = root.GeneralEdCore;
    var view = viewOf(ex, c);
    var domainText = (c.domainCodes && c.domainCodes.length) ? '（' + GE.labelOf(c.domainCodes[0]) + '）' : '';
    var del = btnEl('刪除', 'btn danger small');
    return kids(h('tr'), [td(c.name), td(view.category + domainText), td(String(view.credits), true), td(del, true)]);
  }

  function courseTable(ex, list) {
    var t = h('table');
    t.appendChild(thead([['課程'], ['類別'], ['學分', true], ['', true]]));
    var tb = h('tbody');
    list.forEach(function (c) { tb.appendChild(courseRow(ex, c)); });
    t.appendChild(tb);
    return t;
  }

  /** 學期規劃的學期卡片與提醒（與 planner.js 的 render 相同） */
  function planPanel(ex, courses, limit) {
    var PC = root.PlannerCore;
    var ctx = ctxOf(ex);
    var card = cardEl('學期修課規劃', '每學期的學分與提醒');
    var wbox = h('div');
    wbox.style.marginTop = '4px';
    var warn = PC.warnings(courses, limit, ctx);
    if (warn.length === 0) wbox.appendChild(resultBox('safe', 'check', '目前沒有需要注意的事項。'));
    else warn.forEach(function (m) { wbox.appendChild(h('div', 'result watch', m)); });
    card.appendChild(wbox);
    var grid = h('div', 'term-grid');
    PC.termSummary(courses, limit, ctx).forEach(function (t) {
      var sub = t.limit === null ? '' : ' ／ 上限 ' + t.limit;
      var minTxt = t.courses.length && t.minCredits !== null ? ' ／ 下限 ' + t.minCredits : '';
      var box = h('div', 'term-box' + (t.status === 'over' ? ' over' : ''));
      kids(box, [
        h('div', 'term-title', t.label),
        h('div', 'term-sub', t.credits + ' 學分' + sub + minTxt + (t.status === 'over' ? '（超過）' : ''))
      ]);
      if (t.courses.length === 0) box.appendChild(h('div', 'term-sub', '尚未排課'));
      t.courses.forEach(function (c) {
        box.appendChild(h('div', 'term-course', '・' + c.name + '（' + viewOf(ex, c).credits + '）'));
      });
      grid.appendChild(box);
    });
    card.appendChild(grid);
    return card;
  }

  /** 設定頁的「每學期學分上下限」表（與 planner.js 的 renderTermTable 相同） */
  function termTableCard(ex, courses) {
    var PC = root.PlannerCore;
    var SC = root.StudentCore;
    var card = cardEl('學分設定', '留空表示不設定。');
    card.appendChild(h('h3', 'card-title-sm', '每學期學分上下限（依年級）'));
    var box = h('div', 'term-table');
    box.style.gridTemplateColumns = '5.5em repeat(4, minmax(0, 1fr))';
    ['年級', '上學期下限', '上學期上限', '下學期下限', '下學期上限'].forEach(function (t) {
      box.appendChild(h('div', 'term-th', t));
    });
    var years = {};
    PC.termsFor(courses, { grade: ex.settings.profileGrade }).forEach(function (t) { years[t.key.split('-')[0]] = true; });
    var upIn = null;
    Object.keys(years).sort().forEach(function (y) {
      box.appendChild(h('div', 'term-year', SC.gradeLabel(y)));
      ['1', '2'].forEach(function (sem) {
        var key = y + '-' + sem;
        var mins = (ex.settings.semesterMins || {})[key];
        var lims = (ex.settings.semesterLimits || {})[key];
        box.appendChild(inputEl({ cls: 'num', value: mins, ph: '未設定', label: key + ' 下限' }));
        var li = inputEl({ cls: 'num', value: lims, ph: '未設定', label: key + ' 上限' });
        box.appendChild(li);
        if (key === '2-1') upIn = li;
      });
    });
    card.appendChild(box);
    return { card: card, upIn: upIn };
  }

  /** 新增課程的對話框（與 index.html 的 #add-modal 相同欄位） */
  function addModal(frame, ex) {
    var GE = root.GeneralEdCore;
    var SC = root.StudentCore;
    var m = frame.modal;
    m.textContent = '';
    var grade = selectEl(SC.gradeOptions().map(function (o) { return { value: o.value, text: o.label }; }), '2');
    var sem = selectEl([{ value: '1', text: '上學期' }, { value: '2', text: '下學期' }], '1');
    var cats = (root.CreditCore.DEFAULT_CATEGORIES || ['必修', '選修', '通識']).map(function (c) { return { value: c, text: c }; });
    var cat = selectEl(cats, '必修');
    var areaOpts = [{ value: '', text: '不指定' }];
    var areaCodes = {};
    GE.GROUPS.forEach(function (g) {
      g.subgroups.forEach(function (sg) {
        areaCodes[sg.name] = sg.codes;
        areaOpts.push({ value: sg.name, text: sg.name });
      });
    });
    var area = selectEl(areaOpts, '');
    var areaLabel = labelWith('領域', area);
    areaLabel.style.display = 'none';
    var domain = selectEl([{ value: '', text: '不指定' }], '');
    var domainLabel = labelWith('學門', domain);
    domainLabel.style.display = 'none';
    var name = inputEl({ type: 'text', cls: 'name', value: '', ph: '例如：微積分', label: '課程名稱' });
    var credits = inputEl({ cls: 'num', value: 3, label: '學分' });
    var add = btnEl('新增', 'btn');
    var form = h('form', 'row');
    kids(form, [
      labelWith('學年', grade), labelWith('學期', sem), labelWith('類別', cat),
      areaLabel, domainLabel, labelWith('課程名稱', name), labelWith('學分', credits), add
    ]);
    var card = h('div', 'onboard-card');
    var actions = h('div', 'onboard-actions');
    var close = btnEl('關閉', 'btn ghost');
    actions.appendChild(close);
    kids(card, [h('h2', null, '新增課程'), form, h('p', 'msg', ''), actions]);
    m.appendChild(card);
    return {
      cat: cat, area: area, areaLabel: areaLabel, domain: domain, domainLabel: domainLabel,
      setArea: function (name) {
        setIn(area, name);
        domain.textContent = '';
        domain.appendChild(h('option', null, '不指定'));
        domain.firstChild.value = '';
        (areaCodes[name] || []).forEach(function (code) {
          var op = h('option', null, code + ' ' + GE.LABELS[code]);
          op.value = code;
          domain.appendChild(op);
        });
        domainLabel.style.display = name ? '' : 'none';
      },
      showGeneral: function (on) { areaLabel.style.display = on ? '' : 'none'; if (!on) { domainLabel.style.display = 'none'; } },
      name: name, credits: credits, add: add
    };
  }

  // ---------- 場景：成績、GPA 與棄保（與 frontend/js/ui/gradebook.js 相同） ----------

  function gbSummaryRow(ex, c, scale) {
    var s = courseSummary(ex, c, scale);
    var status;
    if (s.error) status = '設定有誤';
    else if (!s.hasScores) status = '尚未輸入';
    else if (s.status === 'achieved') status = '已達及格';
    else if (s.status === 'needed') status = '需要 ' + s.neededAvg + ' 分';
    else status = '無法及格';
    return kids(h('tr'), [
      td(c.name),
      td(String(s.credits), true),
      td(s.currentAvg == null ? '—' : String(s.currentAvg), true),
      td(status),
      td(s.letter || '—'),
      td(s.gp == null ? '—' : String(s.gp), true)
    ]);
  }

  /** GPA 與各學期 GPA、棄保模擬，三段都與真實網站相同 */
  function gpaSections(ex) {
    var GPA = root.GpaCore;
    var PC = root.PlannerCore;
    var HC = root.HealthCore;
    var ST = root.StrategyCore;
    var scale = scaleOf(ex);
    var courses = ex.courses;
    var sums = courses.map(function (c) { return { s: courseSummary(ex, c, scale), c: c }; });
    var items = sums.filter(function (x) { return x.s.final != null; }).map(function (x) { return { score: x.s.final, credits: x.s.credits }; });
    var pending = sums.length - items.length;
    var out = h('div');

    var g = GPA.gpaOf(items, scale);
    var gcard = cardEl('GPA 與門檻', 'GPA 只計入權重全部輸入完成的課程。門檻與等第對照表請在「設定」頁調整。');
    if (g.gpa == null) {
      gcard.appendChild(resultBox('no_data', 'info', '尚無已完成的最終成績，無法計算 GPA。'));
    } else {
      var th = ex.settings.gpaThreshold === '' || ex.settings.gpaThreshold == null ? GPA.DEFAULT_THRESHOLD : Number(ex.settings.gpaThreshold);
      var m = GPA.meetsThreshold(g.gpa, th);
      var msg = 'GPA ' + g.gpa + '（已計入 ' + g.count + ' 科，學分 ' + g.credits + '）。';
      msg += m.ok ? ' 已達到門檻 ' + th + '（示範）。' : ' 未達門檻 ' + th + '（示範），差 ' + Math.abs(m.diff) + '。';
      gcard.appendChild(resultBox(m.ok ? 'safe' : 'watch', m.ok ? 'check' : 'alert', msg));
    }
    if (pending > 0) gcard.appendChild(h('p', 'hint', pending + ' 科尚未完成所有成績項目，未計入 GPA。'));
    gcard.appendChild(h('h3', 'card-title-sm', '各學期 GPA'));
    gcard.appendChild(h('p', 'hint', '依學期分別計算，不受上方學期篩選影響。條形以 4.3 制為滿分換算，僅供比較。'));
    var labels = {};
    PC.TERMS.forEach(function (t) { labels[t.key] = t.label; });
    var trend = GPA.trendByTerm(courses.map(function (c) {
      var s = courseSummary(ex, c, scale);
      return { term: c.term || '', score: s.final, credits: s.credits };
    }), scale);
    var maxGp = Math.max.apply(null, scale.map(function (r) { return Number(r.gp) || 0; })) || 1;
    trend.forEach(function (r) {
      var name = r.term ? (labels[r.term] || r.term) : '未排入學期';
      var text, bar = '';
      if (r.gpa == null) text = '尚無最終成績（' + r.pending + ' 科待完成）';
      else {
        text = 'GPA ' + r.gpa + '（' + r.count + ' 科，' + r.credits + ' 學分）';
        if (r.pending) text += '，另 ' + r.pending + ' 科未計入';
        bar = HC.barText(Math.round(r.gpa / maxGp * 100));
      }
      var row = kids(h('div', 'tbar'), [h('span', 'tbar-label', name), h('span', 'tbar-bar', bar), h('span', 'tbar-text', text)]);
      gcard.appendChild(row);
    });
    out.appendChild(gcard);

    var sim = ST.dropSimulation(courses.map(function (c) {
      var v = viewOf(ex, c);
      return { name: c.name, credits: v.credits, category: v.category, grades: c.grades };
    }), scale);
    var scard = cardEl('策略性棄保模擬', '假設某科當掉（不計學分、積點以 0 計入），試算對 GPA 的影響，並依保住順序排列。以已輸入成績的平均估算，不是最終成績。擋修關係目前沒有資料，無法判斷；二一、退學規定請以學校公告為準。');
    var head = '目前 GPA 估算 ' + (sim.baseGpa == null ? '—' : sim.baseGpa) + '（以已輸入項目的平均估算）';
    if (sim.unscoredCount > 0) head += '；另有 ' + sim.unscoredCount + ' 科尚未輸入成績，未納入模擬。';
    scard.appendChild(h('p', 'msg', head));
    var st = h('table');
    st.appendChild(thead([['順序', true], ['課程'], ['學分', true], ['目前估算', true], ['優先度'], ['當掉後 GPA', true], ['GPA 下降', true]]));
    var stb = h('tbody');
    sim.rows.forEach(function (row, i) {
      stb.appendChild(kids(h('tr'), [
        td(String(i + 1), true), td(row.name), td(String(row.credits), true), td(String(row.score), true),
        td(PRIORITY_TEXT[row.priority]), td(row.gpaIfDropped == null ? '—' : String(row.gpaIfDropped), true),
        td(row.deltaGpa == null ? '—' : String(row.deltaGpa), true)
      ]));
    });
    st.appendChild(stb);
    scard.appendChild(st);
    out.appendChild(scard);
    return out;
  }

  // ---------- 場景清單 ----------

  function buildScenes() {
    NOW = new Date();

    // 快要被當（範例 A）：風險與各項目需要的分數
    var exA = exOf('A');
    var mainItemsA = cloneItems(exA.grades.items);
    var needA = root.RiskCore.assessRisk(mainItemsA, exA.grades.passLine, thresholdsOf(exA)).neededAvg;
    var perItemA = root.GradeCore.perItemRequired(mainItemsA, exA.grades.passLine, '60');
    var perItemNeed = perItemA.items && perItemA.items[0] ? perItemA.items[0].neededScore : '';

    // 修課與學期規劃（範例 A）
    var coursesA2 = exA.courses.filter(function (c) { return c.term === '2-1'; });
    var sum21 = sumCredits(exA, coursesA2);
    var newCredits = 2;
    var sumAfter = sum21 + newCredits;

    // 要拿書卷獎（範例 B）
    var exB = exOf('B');
    var compared = schemeResults(exB);
    var easiestAvg = '';
    if (compared.results && compared.results[0] && compared.results[0].neededAvg != null) easiestAvg = compared.results[0].neededAvg;

    // 成績中位數（範例 C）：總覽
    var exC = exOf('C');
    var rC = analyzeOf(exC, exC.courses);

    return [
      // ===== 前導教學 =====
      {
        ch: 0, title: '歡迎使用', duration: 12500, sample: null,
        subs: [
          { at: 0, text: '歡迎使用「大學生智慧管理助手」' },
          { at: 3500, text: '側欄下方的四個按鈕，各是一位大學生的範例資料' },
          { at: 8800, text: '載入後會取代目前的資料，之後每一頁的數字都與影片相同' }
        ],
        mount: function (frame) {
          frame.setPage(-1);
          frame.setSub([]);
          frame.setSample(null);
          var card = cardEl('範例資料', '側欄下方有四位大學生的範例，點一下即可載入。');
          SAMPLES.forEach(function (s) {
            var row = h('div', 'tut-srow');
            kids(row, [h('b', null, s.label), h('p', 'hint', s.title)]);
            card.appendChild(row);
          });
          frame.body.appendChild(card);
          var track = frame.sampleBtns.map(function (b, k) { return { at: 1300 + k * 2200, el: b, click: true }; });
          return {
            track: track,
            update: function (t) {
              frame.sampleBtns.forEach(function (b, k) { b.classList.toggle('on', t >= track[k].at); });
              var rows = card.querySelectorAll('.tut-srow');
              rows.forEach(function (r, k) { r.classList.toggle('on', t >= track[k].at); });
            }
          };
        }
      },
      {
        ch: 0, title: '功能總覽', duration: 16500, sample: null,
        subs: [{ at: 0, text: '左側是七個功能頁，依序點選看看' }].concat(NAV_DESC.map(function (d, i) {
          return { at: 1700 + i * 2100, text: d };
        })),
        mount: function (frame) {
          frame.setSample(null);
          var pages = NAV_TITLE.map(function (title) {
            var c = cardEl(title);
            c.style.display = 'none';
            frame.body.appendChild(c);
            return c;
          });
          var track = NAV.map(function (_, i) { return { at: 1500 + i * 2100, el: frame.navBtns[i], click: true, tab: i }; });
          var shown = -2;
          var subBtns = [];
          return {
            track: track,
            update: function (t) {
              var idx = -1;
              track.forEach(function (k) { if (k.at <= t) idx = k.tab; });
              if (idx === shown) return;
              shown = idx;
              frame.setPage(idx);
              pages.forEach(function (c, k) { c.style.display = k === idx ? '' : 'none'; });
              if (idx === 1) subBtns = frame.setSub(COURSE_SUB, 0);
              else if (idx === 2) subBtns = frame.setSub(GRADE_SUB, 0);
              else { frame.setSub([]); subBtns = []; }
            }
          };
        }
      },

      // ===== 快要被當（範例 A）=====
      {
        ch: 1, title: '快要被當：先看「及格風險」', duration: 17000, sample: 'A',
        subs: [
          { at: 0, text: '成績頁的「及格風險」：輸入分數，風險等級即時更新' },
          { at: 3000, text: '期中考輸入 20 分' },
          { at: 7300, text: '再輸入出席 100 分' },
          { at: 11800, text: '剩餘項目平均要 ' + needA + ' 分才能及格，超過 70 分會顯示「注意」' }
        ],
        mount: function (frame) {
          frame.setPage(2);
          frame.setSub(GRADE_SUB, 0);
          frame.setSample('A');
          var ex = exOf('A');
          var items = cloneItems(ex.grades.items);
          items[0].score = ''; items[1].score = ''; items[2].score = '';
          var card = cardEl('及格線與成績項目');
          var riskBox = h('div');
          card.appendChild(riskBox);
          var g = gradeTable(items, ex.grades.passLine);
          card.appendChild(g.wrap);
          frame.body.appendChild(card);
          var last = '';
          return {
            track: [
              { at: 2000, el: g.rows[0].s, click: true },
              { at: 6600, el: g.rows[2].s, click: true },
              { at: 11000, el: riskBox, click: false }
            ],
            update: function (t) {
              var mid = typed('20', 2800, t, 130);
              var att = typed('100', 7600, t, 130);
              items[0].score = mid;
              items[2].score = att;
              setIn(g.rows[0].s, mid);
              setIn(g.rows[2].s, att);
              var key = mid + '|' + att;
              if (key !== last) {
                last = key;
                renderRisk(riskBox, ex, items, ex.grades.passLine);
              }
            }
          };
        }
      },
      {
        ch: 1, title: '快要被當：各項目需要多少分', duration: 14000, sample: 'A',
        subs: [
          { at: 0, text: '「各項目個別需要多少」：每個尚未輸入的項目各算一次' },
          { at: 3000, text: '期末考要 ' + perItemNeed + ' 分才能及格' },
          { at: 8000, text: '其他未輸入的項目，以這裡設定的假設分數計算' }
        ],
        mount: function (frame) {
          frame.setPage(2);
          frame.setSub(GRADE_SUB, 0);
          frame.setSample('A');
          var ex = exOf('A');
          var items = cloneItems(ex.grades.items);
          var card = cardEl('及格線與成績項目');
          var riskBox = h('div');
          card.appendChild(riskBox);
          renderRisk(riskBox, ex, items, ex.grades.passLine);
          var section = h('div');
          section.style.marginTop = '4px';
          section.appendChild(h('h3', 'card-title-sm', '各項目個別需要多少'));
          section.appendChild(h('p', 'hint', '其他未輸入的項目以此分數計算。'));
          var others = inputEl({ cls: 'num', value: 60, label: '其他未輸入項目的假設分數' });
          var calc = btnEl('計算各項目', 'btn small');
          section.appendChild(kids(h('form', 'row'), [labelWith('其他未輸入項目的假設分數', others), calc]));
          var piResult = h('div');
          piResult.style.marginTop = '6px';
          section.appendChild(piResult);
          card.appendChild(section);
          var g = gradeTable(items, ex.grades.passLine);
          card.appendChild(g.wrap);
          frame.body.appendChild(card);
          var shown = false;
          return {
            track: [{ at: 1800, el: calc, click: true }],
            update: function (t) {
              if (t < 2600 || shown) return;
              shown = true;
              piResult.textContent = '';
              var r = root.GradeCore.perItemRequired(items, ex.grades.passLine, '60');
              if (r.error) { piResult.appendChild(resultBox('impossible', 'x', r.error)); return; }
              if (r.status === 'achieved') { piResult.appendChild(resultBox('achieved', 'check', '目前已達及格線，不需要再計算。')); return; }
              r.items.forEach(function (it) {
                var text = it.impossible
                  ? it.name + '（權重 ' + it.weight + '%）：即使拿 100 分，在其他項目都是 60 分的情況下仍無法及格。'
                  : it.name + '（權重 ' + it.weight + '%）：需要 ' + it.neededScore + ' 分（假設其他未輸入項目皆為 60 分）';
                piResult.appendChild(resultBox(it.impossible ? 'impossible' : 'needed', 'info', text));
              });
            }
          };
        }
      },

      // ===== 成績設定 =====
      {
        ch: 2, title: '成績設定：權重加總不可超過 100%', duration: 15000, sample: 'A',
        subs: [
          { at: 0, text: '每個項目的權重與及格線，都可以自行設定' },
          { at: 3200, text: '把期末考的權重改成 80%，加總變成 120%' },
          { at: 9000, text: '改回 60% 後，結果就會恢復正常' }
        ],
        mount: function (frame) {
          frame.setPage(2);
          frame.setSub(GRADE_SUB, 0);
          frame.setSample('A');
          var ex = exOf('A');
          var items = cloneItems(ex.grades.items);
          var card = cardEl('及格線與成績項目');
          var riskBox = h('div');
          card.appendChild(riskBox);
          var g = gradeTable(items, ex.grades.passLine);
          card.appendChild(g.wrap);
          var msgP = h('p', 'msg', '');
          card.appendChild(msgP);
          frame.body.appendChild(card);
          var last = '';
          return {
            track: [
              { at: 2200, el: g.rows[1].w, click: true },
              { at: 9200, el: g.rows[1].w, click: true }
            ],
            update: function (t) {
              var w = t >= 3300 && t < 9000 ? '80' : '60';
              items[1].weight = w;
              setIn(g.rows[1].w, w);
              var err = root.GradeCore.validateGrades(items, ex.grades.passLine);
              var key = w + '|' + (err || '');
              if (key !== last) {
                last = key;
                msgP.textContent = err || '';
                msgP.className = err ? 'msg err' : 'msg';
                renderRisk(riskBox, ex, items, ex.grades.passLine);
              }
            }
          };
        }
      },

      // ===== 要拿書卷獎（範例 B）=====
      {
        ch: 3, title: '要拿書卷獎：比較目標方案', duration: 15500, sample: 'B',
        subs: [
          { at: 0, text: '「目標與方案」：權重只需輸入一次' },
          { at: 3200, text: '每個方案填入已知的分數，留空的項目就是要算的' },
          { at: 6600, text: '按「比較方案」，算出各方案需要的平均分數' },
          { at: 11200, text: '最省力的方案會標示「最省力」' }
        ],
        mount: function (frame) {
          frame.setPage(2);
          frame.setSub(GRADE_SUB, 1);
          frame.setSample('B');
          var ex = exOf('B');
          var t = ex.target;
          var card = cardEl('目標分數與方案比較', '權重只需輸入一次。每個方案填入不同的已知分數，留空的項目就是要算出需要多少分的項目（最多 3 個方案）。');
          var tgt = inputEl({ cls: 'num', value: t.target, label: '目標總分' });
          card.appendChild(kids(h('form', 'row'), [labelWith('目標總分', tgt)]));
          var tw = h('div');
          tw.style.marginTop = '6px';
          var table = h('table');
          var hd = [['項目'], ['權重 %', true]];
          t.schemeNames.forEach(function (n) { hd.push([n, false]); });
          hd.push(['']);
          table.appendChild(thead(hd));
          var tb = h('tbody');
          var scoreIns = [];
          t.items.forEach(function (it) {
            var n = inputEl({ type: 'text', cls: 'name', value: it.name, label: '項目名稱' });
            var w = inputEl({ cls: 'num', value: it.weight, label: '權重 %' });
            var cells = [td(n), td(w, true)];
            var row = [];
            t.schemeNames.forEach(function (_, j) {
              var s = inputEl({ cls: 'score-input', value: it.scores[j], ph: '未輸入', label: '方案分數' });
              row.push(s);
              cells.push(td(s, true));
            });
            cells.push(td(btnEl('刪除', 'btn danger small')));
            scoreIns.push(row);
            tb.appendChild(kids(h('tr'), cells));
          });
          table.appendChild(tb);
          tw.appendChild(table);
          card.appendChild(tw);
          var bt = h('div');
          bt.style.cssText = 'margin-top:6px;display:flex;gap:8px;flex-wrap:wrap';
          var compareBtn = btnEl('比較方案', 'btn small');
          kids(bt, [btnEl('＋ 項目', 'btn ghost small'), compareBtn]);
          card.appendChild(bt);
          var resBox = h('div');
          resBox.style.marginTop = '6px';
          card.appendChild(resBox);
          frame.body.appendChild(card);
          var shown = false;
          return {
            track: [{ at: 5300, el: compareBtn, click: true }],
            update: function (tt) {
              if (tt >= 5600 && !shown) {
                shown = true;
                renderSchemeResults(resBox, compared);
              }
              scrollBody(frame.body, resBox.offsetTop - 4, tt, 5600, 8200);
            }
          };
        }
      },

      // ===== 修課與學期規劃（範例 A）=====
      {
        ch: 4, title: '修課：新增課程', duration: 16500, sample: 'A',
        subs: [
          { at: 0, text: '「修課」的已選課程：依學年與學期篩選' },
          { at: 2600, text: '按「新增」，開啟新增課程的視窗' },
          { at: 5200, text: '類別選「通識」，會出現領域與學門' },
          { at: 9200, text: '填入課程名稱與學分，按「新增」' },
          { at: 12800, text: '清單裡的學期共 ' + (coursesA2.length + 1) + ' 門、' + sumAfter + ' 學分' }
        ],
        mount: function (frame) {
          frame.setPage(1);
          frame.setSub(COURSE_SUB, 0);
          frame.setSample('A');
          var ex = exOf('A');
          var SC = root.StudentCore;
          var list = ex.courses.filter(function (c) { return c.term === '2-1'; });
          var card = h('div', 'card');
          var head = h('div', 'card-head');
          var openBtn = btnEl('新增', 'btn small');
          kids(head, [h('h2', null, '已選課程'), openBtn]);
          card.appendChild(head);
          var filt = h('form', 'row');
          filt.style.marginBottom = '6px';
          var fg = selectEl(SC.gradeOptions().map(function (o) { return { value: o.value, text: o.label }; }), '2');
          var fs = selectEl([{ value: '1', text: '上學期' }, { value: '2', text: '下學期' }], '1');
          kids(filt, [labelWith('學年', fg), labelWith('學期', fs)]);
          card.appendChild(filt);
          var summary = h('p', 'msg', '二年級上學期：共 ' + list.length + ' 門，' + sum21 + ' 學分');
          card.appendChild(summary);
          var listBox = h('div');
          var tbl = courseTable(ex, list);
          listBox.appendChild(tbl);
          var added = courseRow(ex, { name: '英文（三）', category: '通識', credits: newCredits, term: '2-1', domainCodes: ['A06'], grades: {} });
          added.style.display = 'none';
          tbl.querySelector('tbody').appendChild(added);
          card.appendChild(listBox);
          frame.body.appendChild(card);

          // 新增課程的視窗
          var dlg = addModal(frame, ex);
          frame.modal.hidden = true;
          var areaSet = false;
          return {
            track: [
              { at: 1500, el: openBtn, click: true },
              { at: 4900, el: dlg.cat, click: true },
              { at: 8900, el: dlg.add, click: true }
            ],
            update: function (t) {
              frame.modal.hidden = !(t >= 2000 && t < 9500);
              var general = t >= 5000;
              dlg.cat.value = general ? '通識' : '必修';
              dlg.showGeneral(general && t < 9500);
              if (t >= 5600 && !areaSet) { areaSet = true; dlg.setArea('語文表達'); }
              if (t < 5600) areaSet = false;
              if (t >= 5600 && t < 9500) dlg.domain.value = t >= 6600 ? 'A06' : '';
              dlg.name.value = typed('英文（三）', 6400, t, 150);
              dlg.credits.value = t >= 8000 ? '2' : '3';
              added.style.display = t >= 9500 ? '' : 'none';
              summary.textContent = t >= 9500
                ? '二年級上學期：共 ' + (list.length + 1) + ' 門，' + sumAfter + ' 學分'
                : '二年級上學期：共 ' + list.length + ' 門，' + sum21 + ' 學分';
            }
          };
        }
      },
      {
        ch: 4, title: '學期規劃與每學期上下限', duration: 24000, sample: 'A',
        subs: [
          { at: 0, text: '修課的「學期規劃」：依學期看學分與提醒' },
          { at: 4200, text: '只有「選修」學分的提醒，請確認是否有規劃' },
          { at: 8200, text: '到「設定」調整每學期的學分上限' },
          { at: 11000, text: '把二年級上學期上限改為 12，超過會標示' },
          { at: 17400, text: '回到「學期規劃」，就會看到超過上限的提醒' }
        ],
        mount: function (frame) {
          frame.setSample('A');
          var ex = exOf('A');
          var courses = ex.courses;
          var limit0 = limitsOf(ex);
          var limit1 = Object.assign({}, limit0, { '2-1': 12 });
          var planA = planPanel(ex, courses, limit0);
          var planB = planPanel(ex, courses, limit1);
          planB.style.display = 'none';
          var term = termTableCard(ex, courses);
          term.card.style.display = 'none';
          frame.body.appendChild(planA);
          frame.body.appendChild(planB);
          frame.body.appendChild(term.card);
          var mode = '';
          return {
            track: [
              { at: 8000, el: frame.navBtns[6], click: true },
              { at: 10600, el: term.upIn, click: true },
              { at: 17000, el: frame.navBtns[1], click: true }
            ],
            update: function (t) {
              var m = t < 8000 ? 'plan' : (t < 17000 ? 'settings' : 'plan2');
              if (m !== mode) {
                mode = m;
                if (m === 'settings') {
                  frame.setPage(6);
                  frame.setSub([]);
                  planA.style.display = 'none'; planB.style.display = 'none'; term.card.style.display = '';
                } else {
                  frame.setPage(1);
                  frame.setSub(COURSE_SUB, 1);
                  planA.style.display = m === 'plan' ? '' : 'none';
                  planB.style.display = m === 'plan2' ? '' : 'none';
                  term.card.style.display = 'none';
                }
              }
              // 二年級上學期的上限：原本 25，改成 12 的過程（清空、輸入 1、輸入 12）
              term.upIn.value = t < 9000 ? '25' : (t < 9400 ? '' : (t < 9800 ? '1' : '12'));
            }
          };
        }
      },

      // ===== 成績中位數（範例 C）=====
      {
        ch: 5, title: '總覽：學分進度與提醒', duration: 19000, sample: 'C',
        subs: [
          { at: 0, text: '「總覽」：畢業進度、各類別學分與占比' },
          { at: 5000, text: '每學期的學分，超過上限或未達下限都會標示' },
          { at: 10500, text: '提醒與通識領域，會依課程即時更新' },
          { at: 15500, text: '成績中位數的大學生，目前沒有提醒' }
        ],
        mount: function (frame) {
          frame.setPage(0);
          frame.setSub([]);
          frame.setSample('C');
          var ex = exOf('C');
          var courses = ex.courses;
          var r = analyzeOf(ex, courses);
          var gen = generalOf(ex, courses);
          var HC = root.HealthCore;
          var box = frame.body;
          var gradCredits = ex.settings.gradCredits;
          var c1 = cardEl('畢業進度');
          var stats = h('div', 'stat-grid');
          [
            { label: '總學分', value: r.total, note: r.unscheduledCredits ? '含未排入學期 ' + r.unscheduledCredits + ' 學分' : '' },
            { label: '課程數', value: r.courseCount, note: r.unscheduledCount ? '未排入學期 ' + r.unscheduledCount + ' 門' : '' },
            { label: '修課學期數', value: r.activeTermCount, note: '共 ' + r.termCount + ' 學期' }
          ].forEach(function (s) {
            var kk = [h('div', 'stat-label', s.label), h('div', 'stat-value', String(s.value))];
            if (s.note) kk.push(h('div', 'stat-note', s.note));
            stats.appendChild(kids(h('div', 'stat'), kk));
          });
          c1.appendChild(stats);
          var gb = h('div');
          gb.style.marginTop = '8px';
          if (r.gradCredits) {
            gb.appendChild(h('div', 'total', '已修 ' + r.total + ' / ' + r.gradCredits + ' 學分（' + r.gradPercent + '%）'));
            gb.appendChild(progressBar(r.gradPercent));
            var left = r.gradCredits - r.total;
            gb.appendChild(h('p', 'msg', left > 0 ? '尚差 ' + left + ' 學分。' : '已達畢業學分。'));
          }
          c1.appendChild(gb);
          var bars = h('div', 'tbars');
          HC.categoryLines(r.byCategory, ex.settings.categoryTargets || {}).forEach(function (ln) {
            bars.appendChild(tbarRow(ln.category, ln.percent, ln.detail));
          });
          c1.appendChild(bars);
          box.appendChild(c1);

          var c2 = cardEl('每學期學分');
          var maxCredits = Math.max(1, r.terms.reduce(function (m, t) { return Math.max(m, t.credits, t.limit || 0, t.minCredits || 0); }, 0));
          r.terms.forEach(function (t) {
            var tag;
            if (t.count === 0) tag = h('span', 'tag muted', '尚未規劃');
            else if (t.status === 'over') tag = h('span', 'tag danger', '超過上限 ' + t.limit);
            else if (t.belowMin) tag = h('span', 'tag attn', '目前未達下限 ' + t.minCredits);
            else tag = h('span', 'tag ok', '正常');
            var bar = h('div', 'bar');
            bar.appendChild(h('span'));
            bar.firstChild.style.width = Math.round(t.credits / maxCredits * 100) + '%';
            c2.appendChild(kids(h('div', 'cat-row'), [
              h('div', 'cat-name', t.label), bar,
              kids(h('div', 'cat-num'), [document.createTextNode(t.credits + ' 學分 '), tag])
            ]));
          });
          box.appendChild(c2);

          var c3 = cardEl('提醒');
          var all = r.warnings.concat(gen.warnings || []);
          if (all.length === 0) c3.appendChild(h('div', 'empty', '目前沒有提醒。'));
          else all.forEach(function (m) { c3.appendChild(resultBox('watch', 'alert', m)); });
          box.appendChild(c3);

          var c4 = cardEl('通識領域');
          var unmet = 0;
          gen.groups.forEach(function (grp) {
            grp.subgroups.forEach(function (s) { if (!s.met) unmet++; });
            c4.appendChild(h('p', 'msg', grp.name + '：已修 ' + grp.credits + ' / ' + grp.required + ' 學分'));
          });
          c4.appendChild(h('p', 'msg', unmet > 0 ? '尚有 ' + unmet + ' 個領域未達標。' : '各領域皆已達標。'));
          box.appendChild(c4);

          return {
            track: [],
            update: function (t) {
              scrollBody(box, box.scrollHeight - box.clientHeight, t, 800, 17500);
            }
          };
        }
      },

      // ===== 各科成績、GPA 與棄保（範例 B）=====
      {
        ch: 6, title: '各科成績與每科的最終成績', duration: 16000, sample: 'B',
        subs: [
          { at: 0, text: '成績頁的「各科成績」：每門課各自輸入成績項目' },
          { at: 3500, text: '微積分三個項目都輸入完成，會算出最終成績、等第與積點' },
          { at: 9500, text: '下方「各科摘要」列出每門課的狀態' }
        ],
        mount: function (frame) {
          frame.setPage(2);
          frame.setSub(GRADE_SUB, 2);
          frame.setSample('B');
          var ex = exOf('B');
          var scale = scaleOf(ex);
          var card = cardEl('各科成績', '每門課可以有自己的成績項目；權重加總不可超過 100%。課程請先在「修課」新增。');
          var sel = selectEl(ex.courses.map(function (c, i) { return { value: String(i), text: c.name }; }), '0');
          var pass = inputEl({ cls: 'num', value: ex.courses[0].grades.passLine, label: '及格線' });
          card.appendChild(kids(h('form', 'row'), [labelWith('課程', sel), labelWith('及格線', pass)]));
          var c0 = ex.courses[0];
          var tw = h('div');
          tw.style.marginTop = '6px';
          var table = h('table');
          table.appendChild(thead([['項目'], ['權重 %', true], ['分數（可留空）', true], ['']]));
          var tb = h('tbody');
          c0.grades.items.forEach(function (it) {
            tb.appendChild(kids(h('tr'), [
              td(inputEl({ type: 'text', cls: 'name', value: it.name })),
              td(inputEl({ cls: 'num', value: it.weight }), true),
              td(inputEl({ cls: 'score-input', value: it.score }), true),
              td(btnEl('刪除', 'btn danger small'))
            ]));
          });
          table.appendChild(tb);
          tw.appendChild(table);
          card.appendChild(tw);
          var result = h('div');
          result.style.marginTop = '6px';
          courseResultNodes(ex, c0, scale).forEach(function (n) { result.appendChild(n); });
          card.appendChild(result);
          var sumH = h('h3', 'card-title-sm', '各科摘要');
          sumH.style.marginTop = '10px';
          card.appendChild(sumH);
          var st = h('table');
          st.appendChild(thead([['課程'], ['學分', true], ['目前平均', true], ['狀態'], ['等第'], ['積點', true]]));
          var stb = h('tbody');
          ex.courses.forEach(function (c) { stb.appendChild(gbSummaryRow(ex, c, scale)); });
          st.appendChild(stb);
          card.appendChild(st);
          frame.body.appendChild(card);
          return {
            track: [{ at: 2600, el: pass, click: false }],
            update: function (t) {
              scrollBody(frame.body, sumH.offsetTop - 4, t, 9000, 15500);
            }
          };
        }
      },
      {
        ch: 6, title: 'GPA 與策略性棄保模擬', duration: 20000, sample: 'B',
        subs: [
          { at: 0, text: '「GPA 與門檻」：權重全部輸入完成的課程才計入' },
          { at: 4500, text: '各學期 GPA 依學期分別計算' },
          { at: 10000, text: '「策略性棄保模擬」：假設某科當掉，看對 GPA 的影響' },
          { at: 15000, text: '依保住順序排列，優先度高、學分多的課先保住' }
        ],
        mount: function (frame) {
          frame.setPage(2);
          frame.setSub(GRADE_SUB, 2);
          frame.setSample('B');
          var ex = exOf('B');
          var gpaCard = gpaSections(ex);
          frame.body.appendChild(gpaCard);
          var simCard = gpaCard.lastChild;
          return {
            track: [],
            update: function (t) {
              scrollBody(frame.body, simCard.offsetTop - 4, t, 9500, 15500);
            }
          };
        }
      },

      // ===== 設定與重新播放 =====
      {
        ch: 7, title: '設定：入學學年與各項門檻', duration: 18000, sample: 'A',
        subs: [
          { at: 0, text: '「設定」頁：入學學年決定目前的年級' },
          { at: 4000, text: '畢業學分與各類別目標，用於總覽與畢業條件檢查' },
          { at: 9000, text: '通識與外語、風險門檻與 GPA 門檻，都可以調整' }
        ],
        mount: function (frame) {
          frame.setPage(6);
          frame.setSub([]);
          frame.setSample('A');
          var ex = exOf('A');
          var box = frame.body;
          var c1 = cardEl('入學學年與年級', '入學學年（民國，例如 114）用來自動判斷目前的年級與學期，每學年自動升級。');
          c1.appendChild(kids(h('form', 'row'), [labelWith('入學學年（民國）', inputEl({ cls: 'num', value: ex.settings.enrollYear, label: '入學學年' }))]));
          box.appendChild(c1);
          var c2 = cardEl('學分設定', '留空表示不設定。');
          c2.appendChild(kids(h('form', 'row'), [labelWith('畢業學分（選填）', inputEl({ cls: 'num', value: ex.settings.gradCredits, label: '畢業學分' }))]));
          var ctargets = ex.settings.categoryTargets || {};
          c2.appendChild(h('h3', 'card-title-sm', '各類別學分目標'));
          c2.appendChild(h('p', 'hint', '用於總覽與畢業條件檢查的類別進度；留空表示不設定。'));
          c2.appendChild(kids(h('form', 'row'), [
            labelWith('必修目標', inputEl({ cls: 'num', value: ctargets['必修'], label: '必修目標' })),
            labelWith('選修目標', inputEl({ cls: 'num', value: ctargets['選修'], label: '選修目標' })),
            labelWith('通識目標', inputEl({ cls: 'num', value: ctargets['通識'], label: '通識目標' }))
          ]));
          box.appendChild(c2);
          var c3 = cardEl('通識與外語');
          var cb = h('input');
          cb.type = 'checkbox';
          cb.checked = ex.settings.countForeignLanguageAsGeneralEd !== false;
          cb.tabIndex = -1;
          var cl = h('label', 'hint');
          cl.style.cssText = 'display:flex;flex-direction:row;gap:8px;align-items:center;margin:0';
          kids(cl, [cb, document.createTextNode('外語領域（英文課）計入通識')]);
          c3.appendChild(cl);
          box.appendChild(c3);
          var c4 = cardEl('及格風險門檻', '預設為注意 70、警告 85。');
          c4.appendChild(kids(h('form', 'row'), [
            labelWith('注意（需要分數超過）', inputEl({ cls: 'num', value: ex.settings.riskWatch, label: '注意' })),
            labelWith('警告（需要分數超過）', inputEl({ cls: 'num', value: ex.settings.riskDanger, label: '警告' }))
          ]));
          box.appendChild(c4);
          var c5 = cardEl('GPA 門檻與等第對照表', '示範用的 4.3 制對照表，各校規定不同，請以教務處公告為準。門檻與對照表用於「成績」頁的 GPA 判斷。');
          c5.appendChild(kids(h('form', 'row'), [labelWith('GPA 門檻（示範）', inputEl({ cls: 'num', value: ex.settings.gpaThreshold, label: 'GPA 門檻' }))]));
          var sc = h('table');
          sc.appendChild(thead([['等第'], ['分數下限', true], ['積點', true]]));
          var scb = h('tbody');
          root.GpaCore.DEFAULT_SCALE.forEach(function (r) {
            scb.appendChild(kids(h('tr'), [
              td(inputEl({ type: 'text', cls: 'num', value: r.letter, label: '等第' })),
              td(inputEl({ cls: 'num', value: r.min }), true),
              td(inputEl({ cls: 'num', value: r.gp }), true)
            ]));
          });
          sc.appendChild(scb);
          c5.appendChild(sc);
          box.appendChild(c5);
          return {
            track: [],
            update: function (t) {
              scrollBody(box, box.scrollHeight - box.clientHeight, t, 2000, 17000);
            }
          };
        }
      },
      {
        ch: 7, title: '重新播放與不再顯示', duration: 12000, sample: null,
        subs: [
          { at: 0, text: '隨時可以按側欄最下方的「教學與示範」重新播放' },
          { at: 4500, text: '勾選「不再顯示教學與示範」，之後開啟網站就不會自動播放' },
          { at: 9000, text: '「跳過新手教學」可略過本次；播完後按鈕會變成「確認」' }
        ],
        mount: function (frame) {
          frame.setPage(-1);
          frame.setSub([]);
          frame.setSample(null);
          frame.body.appendChild(cardEl('教學與示範', '隨時可以從側欄最下方重新播放這段影片。'));
          return {
            track: [{ at: 2200, el: frame.infoBtn, click: true }],
            update: function (t) {
              frame.infoBtn.classList.toggle('on', t >= 2200);
            }
          };
        }
      }
    ];
  }

  // ---------- 播放器 ----------

  var DOM = null;
  var st = {
    open: false,
    scenes: null,
    index: 0,
    scene: null,
    view: null,
    t: 0,
    playing: false,
    finished: false,
    raf: 0,
    last: 0,
    onClosed: null
  };

  function totalMs() {
    return st.scenes.reduce(function (sum, s) { return sum + s.duration; }, 0);
  }
  function elapsedBefore(i) {
    var sum = 0;
    for (var k = 0; k < i; k++) sum += st.scenes[k].duration;
    return sum;
  }
  function firstSceneOf(ch) {
    for (var i = 0; i < st.scenes.length; i++) if (st.scenes[i].ch === ch) return i;
    return 0;
  }
  function chapterLabel(ch) {
    var c = CHAPTERS[ch];
    return c.kind === 'demo' ? '示範影片 ' + c.n + ' ／ 3　' + c.label : '教學　' + c.label;
  }
  function captionAt(subs, t) {
    var text = '';
    subs.forEach(function (x) { if (x.at <= t) text = x.text; });
    return text;
  }

  function ensureDom() {
    if (DOM) return DOM;
    var overlay = h('div', 'tut-overlay');
    overlay.hidden = true;
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-labelledby', 'tut-title');

    var card = h('div', 'tut-card');
    var eyebrow = h('div', 'tut-eyebrow');
    var title = h('h2', 'tut-title');
    title.id = 'tut-title';

    var chipsWrap = h('div', 'tut-chips');
    var chips = CHAPTERS.map(function (c, ci) {
      var b = tbtn(c.short, 'tut-chip');
      b.addEventListener('click', function () { seekScene(firstSceneOf(ci), 0); });
      chipsWrap.appendChild(b);
      return b;
    });

    var stage = h('div', 'tut-stage');
    var cursor = h('div', 'tut-cursor');
    cursor.innerHTML = CURSOR_SVG;
    var caption = h('div', 'tut-caption');
    kids(stage, [cursor, caption]);

    var prev = tbtn('« 上一段');
    var play = tbtn('暫停');
    var next = tbtn('下一段 »');
    var bar = h('div');
    var progress = kids(h('div', 'tut-progress'), [bar]);
    var time = h('span', 'tut-time', '00:00 / 00:00');
    var controls = h('div', 'tut-controls');
    kids(controls, [prev, play, next, progress, time]);

    var hide = h('input');
    hide.type = 'checkbox';
    var label = h('label', 'tut-check');
    kids(label, [hide, h('span', null, '不再顯示教學與示範')]);
    var skip = tbtn('跳過新手教學');
    var foot = kids(h('div', 'tut-foot'), [label, skip]);

    kids(card, [eyebrow, title, chipsWrap, stage, controls, foot]);
    overlay.appendChild(card);
    document.body.appendChild(overlay);

    prev.addEventListener('click', prevScene);
    play.addEventListener('click', togglePlay);
    next.addEventListener('click', nextScene);
    skip.addEventListener('click', close);
    hide.addEventListener('change', function () { setHiddenFlag(hide.checked); });
    document.addEventListener('keydown', function (e) {
      if (st.open && e.key === 'Escape') close();
    });
    window.addEventListener('resize', function () { if (st.open && st.scene) renderAt(st.t); });

    DOM = {
      overlay: overlay, eyebrow: eyebrow, title: title, chips: chips, stage: stage, cursor: cursor,
      caption: caption, prev: prev, play: play, next: next, bar: bar, time: time,
      hide: hide, skip: skip
    };
    return DOM;
  }

  function updateChrome() {
    if (!DOM) return;
    DOM.play.textContent = st.finished ? '重播' : (st.playing ? '暫停' : '播放');
    DOM.skip.textContent = st.finished ? '確認' : '跳過新手教學';
    DOM.skip.classList.toggle('primary', st.finished);
    DOM.chips.forEach(function (b, ci) {
      if (st.scene && st.scene.ch === ci) b.setAttribute('aria-current', 'step');
      else b.removeAttribute('aria-current');
    });
  }

  function clearFrames() {
    Array.prototype.forEach.call(DOM.stage.querySelectorAll('.tut-win'), function (n) {
      n.parentNode.removeChild(n);
    });
  }

  /** 游標依 track 移動：track 的每一項 {at, el, click} 代表「在 at 毫秒抵達 el」 */
  function cursorUpdate(stage, cursor, track, start, t) {
    var sRect = stage.getBoundingClientRect();
    function posOf(el) {
      var r = el.getBoundingClientRect();
      return { x: r.left - sRect.left + Math.min(r.width * 0.25, 48), y: r.top - sRect.top + r.height / 2 };
    }
    var from = start || { x: sRect.width * 0.6, y: sRect.height * 0.55 };
    var k = 0;
    while (k < track.length && track[k].at <= t) k++;
    var prev = k > 0 ? track[k - 1] : null;
    if (prev) from = posOf(prev.el);
    var pos = from;
    if (k < track.length) {
      var next = track[k];
      var begin = next.at - MOVE_MS;
      if (t > begin) {
        var p = clamp((t - begin) / MOVE_MS, 0, 1);
        var e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        var to = posOf(next.el);
        pos = { x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e };
      }
    }
    cursor.style.transform = 'translate(' + pos.x.toFixed(1) + 'px,' + pos.y.toFixed(1) + 'px)';
    cursor.classList.toggle('pressed', !!(prev && prev.click && t - prev.at < PRESS_MS));
  }

  function setScene(i, t) {
    var sc = st.scenes[i];
    clearFrames();
    st.index = i;
    st.scene = sc;
    st.t = t || 0;
    var frame = buildShell(DOM.stage);
    frame.body.textContent = '';
    st.view = sc.mount(frame);
    DOM.eyebrow.textContent = chapterLabel(sc.ch);
    DOM.title.textContent = sc.title;
    renderAt(st.t);
    updateChrome();
  }

  function renderAt(t) {
    var sc = st.scene;
    var view = st.view;
    if (view.update) view.update(t);
    cursorUpdate(DOM.stage, DOM.cursor, view.track || [], view.start || null, t);
    DOM.caption.textContent = captionAt(sc.subs, t);
    var total = totalMs();
    var done = elapsedBefore(st.index) + clamp(t, 0, sc.duration);
    DOM.bar.style.width = (total ? done / total * 100 : 0) + '%';
    // 時間顯示為實際播放的秒數（場景時間 ÷ SPEED），與加快後的影片長度一致
    DOM.time.textContent = fmt(done / SPEED) + ' / ' + fmt(total / SPEED);
  }

  function tick(ts) {
    st.raf = 0;
    if (!st.playing) return;
    if (st.last) st.t += Math.min(ts - st.last, 100) * SPEED;
    st.last = ts;
    var dur = st.scene.duration;
    if (st.t >= dur) {
      if (st.index < st.scenes.length - 1) {
        setScene(st.index + 1, st.t - dur);
      } else {
        finish();
        return;
      }
    }
    renderAt(st.t);
    st.raf = requestAnimationFrame(tick);
  }

  function play() {
    if (st.finished) {
      st.finished = false;
      setScene(0, 0);
    }
    st.playing = true;
    st.last = 0;
    st.raf = requestAnimationFrame(tick);
    updateChrome();
  }

  function pause() {
    st.playing = false;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.raf = 0;
    updateChrome();
  }

  function togglePlay() {
    if (st.playing) pause();
    else play();
  }

  function finish() {
    pause();
    st.finished = true;
    st.t = st.scene.duration;
    renderAt(st.t);
    updateChrome();
  }

  function nextScene() {
    if (st.index < st.scenes.length - 1) {
      st.finished = false;
      setScene(st.index + 1, 0);
    } else {
      finish();
    }
  }

  function prevScene() {
    st.finished = false;
    setScene(Math.max(0, st.index - 1), 0);
  }

  function seekScene(i, t) {
    st.finished = false;
    setScene(clamp(i, 0, st.scenes.length - 1), t || 0);
  }

  function open(opts) {
    if (st.open) return;
    var d = ensureDom();
    st.scenes = st.scenes || buildScenes();
    st.open = true;
    st.onClosed = (opts && opts.onClosed) || null;
    d.hide.checked = isHiddenFlag();
    d.overlay.hidden = false;
    st.finished = false;
    setScene(0, 0);
    play();
    d.skip.focus();
  }

  function close() {
    if (!st.open) return;
    pause();
    st.open = false;
    DOM.overlay.hidden = true;
    var cb = st.onClosed;
    st.onClosed = null;
    if (cb) cb();
  }

  /**
   * 網站開啟時呼叫。若使用者勾選過「不再顯示」，直接呼叫 onClosed 並回傳 false；
   * 否則打開影片框，關閉時才呼叫 onClosed（例如之後再進行首次設定）。
   */
  function start(onClosed) {
    if (isHiddenFlag()) {
      if (onClosed) onClosed();
      return false;
    }
    try {
      open({ onClosed: onClosed });
      return true;
    } catch (e) {
      // 影片框若出錯，不影響網站其他功能
      st.open = false;
      if (DOM) DOM.overlay.hidden = true;
      if (onClosed) onClosed();
      return false;
    }
  }

  injectCss();

  root.Tutorial = {
    start: start,
    open: function () { open({}); },
    close: close,
    seek: function (sceneIndex, t) {
      if (!st.open) open({});
      seekScene(sceneIndex, t);
    },
    isHidden: isHiddenFlag,
    _debugScene: function () {
      if (!st.scene) return null;
      var track = (st.view && st.view.track) || [];
      var marks = [0].concat(track.map(function (k) { return k.at; }), [st.scene.duration]).sort(function (a, b) { return a - b; });
      var maxGap = 0;
      for (var i = 1; i < marks.length; i++) maxGap = Math.max(maxGap, marks[i] - marks[i - 1]);
      return {
        title: st.scene.title,
        duration: st.scene.duration,
        subs: st.scene.subs.length,
        actions: track.length,
        maxGap: maxGap,
        maxSubLen: Math.max.apply(null, st.scene.subs.map(function (x) { return x.text.length; }))
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
