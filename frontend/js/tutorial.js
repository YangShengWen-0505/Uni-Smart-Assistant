/*
 * 教學與示範影片框（規劃.md 的 US-009）
 *
 * 每次開啟網站都會先跳出；可勾選「不再顯示教學與示範」，或按「跳過新手教學」略過本次。
 * 所有影片都播完後，「跳過新手教學」會變成「確認」。
 *
 * 影片不是 MP4 檔，而是以程式即時繪製的示範畫面：畫面與實際功能相同，
 * 數字由 core/demo.js 計算（與核心邏輯一致，見 tests/core/demo.test.js），不需要額外的影片檔。
 *
 * 結構：前導教學 → 角色 A 示範 → 成績設定教學 → 角色 B 示範 → 學分與課程教學 → 角色 C 示範 → 設定與重新播放
 *
 * 對外介面：window.Tutorial.start(onClosed)、open()、close()、seek(場景, 毫秒)、isHidden()
 */
(function (root) {
  'use strict';

  var DC = null;   // core/demo.js（在 buildScenes 時取得）
  var CC = null;   // core/credits.js

  var KEY_HIDE = 'smart-assistant:tutorial:hide';
  var SPEED = 1.5;     // 播放速度倍率（1 = 原速）；字幕、游標與各段都會等比加快
  var MOVE_MS = 700;   // 游標移動時間
  var PRESS_MS = 350;  // 點擊的漣漪時間

  var NAV = ['學分總覽', '修課', '成績', '設定', '教學與示範'];
  var NAV_DESC = [
    '學分總覽：總學分、各類別學分與占比、每學期是否超過上限，以及學期健康度（平均分數評語與進度條）。',
    '修課：新增課程（可選年級與學期）、指定每門課的學期。',
    '成績：輸入成績，算出剩下的項目需要的分數與風險等級；也能比較三種目標方案、記錄各科成績，並換算 GPA 與棄保模擬。',
    '設定：選擇學院、系所與年級，並可調整學分上限與風險門檻。',
    '教學與示範：隨時可以重新播放這段影片。'
  ];

  /** 章節：教學（tutorial）與三段角色示範（demo） */
  var CHAPTERS = [
    { kind: 'tutorial', label: '前導教學', short: '前導' },
    { kind: 'demo', n: 1, label: '角色 A：快要被當的大學生', short: '角色 A' },
    { kind: 'tutorial', label: '成績設定：權重與及格線', short: '成績設定' },
    { kind: 'demo', n: 2, label: '角色 B：要拿書卷獎的大學生', short: '角色 B' },
    { kind: 'tutorial', label: '新增課程與學分總覽', short: '學分與課程' },
    { kind: 'demo', n: 3, label: '角色 C：成績中位數的大學生', short: '角色 C' },
    { kind: 'tutorial', label: '各科成績、GPA 與棄保模擬', short: '各科與 GPA' },
    { kind: 'tutorial', label: '設定與重新播放', short: '設定' }
  ];

  var PERSONAS = [
    { k: 'A', title: '快要被當的大學生', desc: '知道各科還要多少分才及格，並及早收到風險預警。' },
    { k: 'B', title: '要拿書卷獎的大學生', desc: '算出目標分數需要的成績，比較不同的分數配置。' },
    { k: 'C', title: '成績中位數的大學生', desc: '規劃四年修課進度，確認學分平衡且不超過上限。' }
  ];

  var LEVEL_TEXT = {
    safe: '安全', achieved: '已達及格', watch: '注意', danger: '警告',
    failed: '無法及格', no_data: '尚未輸入', invalid: '設定有誤'
  };

  var CURSOR_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' +
    '<path d="M3 2 L3 19 L7.5 14.8 L10.4 21.2 L13.2 20 L10.4 13.7 L16.5 13.7 Z" fill="#221B17" stroke="#FFF9F1" stroke-width="1.4" stroke-linejoin="round"/></svg>';

  var CSS = [
    '.tut-overlay{position:fixed;inset:0;z-index:120;background:rgba(34,27,23,.55);display:flex;align-items:center;justify-content:center;padding:12px;}',
    '.tut-overlay[hidden],.tut-card [hidden]{display:none!important;}',
    '.tut-card{background:var(--card);border:1px solid var(--border);border-radius:var(--radius-card);width:100%;max-width:920px;max-height:calc(100vh - 24px);overflow-y:auto;padding:18px 18px 14px;box-shadow:0 18px 48px rgba(34,27,23,.25);font-family:var(--font);color:var(--text);}',
    '.tut-eyebrow{font-size:.8rem;color:var(--muted);font-weight:700;letter-spacing:.02em;}',
    '.tut-title{font-size:1.15rem;font-weight:800;letter-spacing:-.01em;margin:2px 0 10px;}',
    '.tut-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px;}',
    '.tut-chip{border:1px solid var(--border);background:var(--paper);color:var(--muted);border-radius:999px;padding:3px 11px;font:inherit;font-size:.8rem;cursor:pointer;}',
    '.tut-chip[aria-current="step"]{background:var(--primary);color:var(--on-primary);border-color:var(--primary);}',
    '.tut-stage{position:relative;height:clamp(260px,min(54vw,52vh),470px);background:var(--neutral);border:1px solid var(--border);border-radius:var(--radius-card);overflow:hidden;}',
    '.tut-win{position:absolute;left:0;right:0;top:0;bottom:78px;display:grid;grid-template-columns:150px minmax(0,1fr);}',
    '.tut-nav{background:var(--nav);color:var(--nav-text);padding:10px 8px;display:flex;flex-direction:column;gap:3px;font-size:12px;}',
    '.tut-nav-item{padding:5px 8px;border-radius:8px;border-left:2px solid transparent;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '.tut-nav-item.on{background:rgba(255,249,241,.12);color:#FFF9F1;border-left-color:var(--accent);font-weight:700;}',
    '.tut-nav-item.special{margin-top:auto;border:1px dashed rgba(237,230,220,.4);text-align:center;}',
    '.tut-nav-item.special.on{border-style:solid;}',
    '.tut-content{padding:12px 14px;overflow-y:auto;font-size:13px;min-width:0;position:relative;display:flex;flex-direction:column;gap:9px;}',
    '.tut-box{background:var(--card);border:1px solid var(--border);border-radius:12px;padding:10px 12px;transition:border-color .2s;}',
    '.tut-box.hl{border-color:var(--accent);box-shadow:0 0 0 2px rgba(201,147,73,.2);}',
    '.tut-personas{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;}',
    '.tut-personas .tut-hint{min-height:3.2em;}',
    '.tut-line,.tut-field{display:flex;align-items:center;gap:8px;margin:4px 0;flex-wrap:wrap;}',
    '.tut-label{color:var(--muted);font-size:12.5px;min-width:3em;}',
    '.tut-hint{color:var(--muted);font-size:12.5px;}',
    '.tut-input{display:inline-flex;align-items:center;white-space:nowrap;min-width:56px;height:26px;padding:0 8px;border:1px solid var(--border);border-radius:8px;background:#fff;font-size:13px;}',
    '.tut-input.ph{color:var(--muted);font-style:italic;}',
    '.tut-input.hl{border-color:var(--accent);box-shadow:0 0 0 2px rgba(201,147,73,.25);}',
    '.tut-course{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;background:var(--paper);border:1px solid var(--border);border-radius:10px;padding:6px 10px;}',
    '.tut-course-name{font-weight:800;}',
    '.tut-course-info{font-size:12px;color:var(--muted);}',
    '.tut-chips-course{display:flex;flex-direction:column;gap:3px;margin-top:6px;}',
    '.tut-course-chip{font-size:11.5px;background:var(--primary);color:var(--on-primary);border-radius:6px;padding:2px 6px;}',
    '.tut-select{min-width:124px;justify-content:space-between;}',
    '.tut-select::after{content:"▾";color:var(--muted);margin-left:8px;}',
    '.tut-table{width:100%;border-collapse:collapse;}',
    '.tut-table th,.tut-table td{text-align:left;padding:5px 8px;border-bottom:1px solid var(--border);font-size:12.5px;white-space:nowrap;}',
    '.tut-table th{color:var(--muted);font-weight:600;}',
    '.tut-pill{display:inline-block;border-radius:999px;padding:2px 9px;font-size:12px;font-weight:700;margin-right:4px;}',
    '.tut-pill.safe,.tut-pill.achieved,.tut-pill.ok{background:var(--ok-soft);color:var(--ok);}',
    '.tut-pill.watch{background:var(--attn-soft);color:var(--attn);}',
    '.tut-pill.danger,.tut-pill.failed,.tut-pill.over{background:var(--danger-soft);color:var(--danger);}',
    '.tut-pill.no_data,.tut-pill.none{background:var(--track);color:var(--muted);}',
    '.tut-msg{font-size:12.5px;color:var(--muted);min-height:1.2em;margin:2px 0 0;}',
    '.tut-msg.err{color:var(--danger);}',
    '.tut-result{font-size:13px;margin-top:6px;}',
    '.tut-badge{display:inline-flex;width:26px;height:26px;border-radius:50%;background:var(--primary);color:var(--on-primary);align-items:center;justify-content:center;font-weight:800;font-size:13px;flex:0 0 auto;}',
    '.tut-phead{display:flex;align-items:center;gap:8px;margin-bottom:4px;}',
    '.tut-ptitle{font-weight:800;font-size:14px;}',
    '.tut-tag{display:inline-block;margin-top:6px;font-size:11.5px;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:1px 8px;}',
    '.tut-form{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap;}',
    '.tut-fakebtn{display:inline-flex;align-items:center;height:26px;padding:0 12px;border-radius:8px;background:var(--primary);color:var(--on-primary);font-size:12.5px;font-weight:700;}',
    '.tut-rowline{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-bottom:1px solid var(--border);font-size:12.5px;}',
    '.tut-bar-row{display:grid;grid-template-columns:70px minmax(0,1fr) 120px;align-items:center;gap:8px;margin:6px 0;font-size:12.5px;}',
    '.tut-bar{height:12px;background:var(--track);border-radius:999px;overflow:hidden;}',
    '.tut-bar > div{height:100%;width:0;background:var(--primary);border-radius:999px;}',
    '.tut-bar > div.alt{background:var(--accent);}',
    '.tut-terms{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;}',
    '.tut-term{border:1px solid var(--border);border-radius:10px;padding:7px 8px;background:#fff;}',
    '.tut-term-name{font-weight:700;font-size:12.5px;}',
    '.tut-term-cred{font-size:17px;font-weight:800;margin:2px 0;}',
    '.tut-schemes{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin-top:8px;}',
    '.tut-scheme{border:1px solid var(--border);border-radius:10px;padding:8px 10px;background:#fff;min-height:88px;}',
    '.tut-scheme.hl{border-color:var(--accent);box-shadow:0 0 0 2px rgba(201,147,73,.25);}',
    '.tut-scheme-title{font-weight:800;}',
    '.tut-scheme-w{font-size:11.5px;color:var(--muted);margin:2px 0 6px;}',
    '.tut-scheme-res{font-size:13px;font-weight:700;}',
    '.tut-star{color:var(--attn);font-weight:800;font-size:12px;margin-left:4px;}',
    '.tut-results{margin-top:12px;}',
    '.tut-stack{flex-direction:column;align-items:flex-start;gap:4px;}',
    '.tut-result{display:flex;gap:8px;align-items:flex-start;padding:10px 12px;margin:6px 0;border-left:3px solid;border-radius:var(--radius-ctl);font-size:13px;line-height:1.5;}',
    '.tut-result .icon{width:16px;height:16px;flex:0 0 auto;margin-top:3px;}',
    '.tut-result>span{flex:1 1 auto;min-width:0;}',
    '.tut-result.needed{background:var(--attn-soft);border-left-color:var(--attn);color:#5A2C1C;}',
    '.tut-result.achieved{background:var(--ok-soft);border-left-color:var(--ok);color:#1F4D3A;}',
    '.tut-result.impossible{background:var(--danger-soft);border-left-color:var(--danger);color:#5C2222;}',
    '.tut-badge{display:inline-flex;align-items:center;gap:4px;font-weight:700;margin-left:8px;white-space:nowrap;color:var(--accent);}',
    '.tut-badge .icon{width:14px;height:14px;}',
    '.tut-btnrow{display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;}',
    '.tut-btn.danger{color:var(--danger);border-color:var(--danger);background:var(--danger-soft);}',
    '.tut-mockcheck{display:inline-flex;align-items:center;gap:6px;color:var(--muted);font-size:12.5px;}',
    '.tut-mockcheck b{display:inline-flex;width:14px;height:14px;border:1px solid var(--muted);border-radius:3px;align-items:center;justify-content:center;font-size:10px;color:var(--on-primary);}',
    '.tut-mockcheck.on b{background:var(--primary);border-color:var(--primary);}',
    '.tut-caption{position:absolute;left:0;right:0;bottom:0;height:78px;display:flex;align-items:center;padding:8px 18px;background:var(--primary);color:#FFF9F1;font-size:14.5px;line-height:1.55;overflow:hidden;}',
    '.tut-cursor{position:absolute;left:0;top:0;width:24px;height:24px;pointer-events:none;z-index:5;will-change:transform;}',
    '.tut-cursor::after{content:"";position:absolute;left:-10px;top:-10px;width:20px;height:20px;border-radius:50%;border:2px solid var(--accent);opacity:0;transform:scale(.4);}',
    '.tut-cursor.pressed::after{animation:tut-ripple .35s ease-out;}',
    '@keyframes tut-ripple{from{opacity:1;transform:scale(.4);}to{opacity:0;transform:scale(1.6);}}',
    '.tut-controls{display:flex;align-items:center;gap:8px;margin-top:12px;flex-wrap:wrap;}',
    '.tut-progress{flex:1 1 200px;height:8px;background:var(--track);border-radius:999px;overflow:hidden;}',
    '.tut-progress > div{height:100%;width:0;background:var(--accent);}',
    '.tut-time{font-variant-numeric:tabular-nums;color:var(--muted);font-size:.85rem;min-width:96px;text-align:right;}',
    '.tut-btn{border:1px solid var(--border);background:var(--paper);color:var(--text);border-radius:var(--radius-ctl);height:36px;padding:0 14px;font:inherit;font-size:.9rem;font-weight:700;cursor:pointer;white-space:nowrap;}',
    '.tut-btn:hover{border-color:var(--muted);}',
    '.tut-btn.primary{background:var(--primary);color:var(--on-primary);border-color:var(--primary);}',
    '.tut-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:14px;padding-top:12px;border-top:1px solid var(--border);flex-wrap:wrap;}',
    '.tut-check{display:inline-flex;align-items:center;gap:8px;font-size:.9rem;color:var(--muted);cursor:pointer;white-space:nowrap;flex:0 0 auto;}',
    '.tut-overlay label.tut-check{flex-direction:row;}',
    '.tut-overlay .tut-check input{display:inline-block;width:16px;height:16px;margin:0;accent-color:var(--primary);}',
    '.tut-open{display:flex;align-items:center;gap:10px;width:100%;margin-top:8px;border:1px dashed rgba(237,230,220,.35);background:transparent;color:var(--nav-text);border-radius:0 var(--radius-ctl) var(--radius-ctl) 0;padding:9px 12px 9px 11px;font:inherit;font-size:.93rem;cursor:pointer;text-align:left;}',
    '.tut-open:hover{background:rgba(255,249,241,.07);}',
    '.tut-open .icon{width:18px;height:18px;flex:0 0 auto;opacity:.85;}',
    '@media (max-height:700px) and (min-width:601px){.tut-win{bottom:64px;}.tut-caption{height:64px;font-size:13.5px;padding:6px 16px;}.tut-content{gap:6px;padding:8px 10px;}.tut-box{padding:6px 10px;}.tut-line{margin:2px 0;}.tut-table th,.tut-table td{padding:2px 6px;}.tut-title{font-size:1.05rem;margin:0 0 6px;}.tut-chips{margin-bottom:8px;}.tut-controls{margin-top:8px;}.tut-foot{margin-top:8px;padding-top:8px;}.tut-card{padding:14px 14px 10px;}.tut-course{padding:4px 8px;}.tut-scheme{min-height:0;}.tut-terms{gap:6px;}.tut-term{padding:4px 6px;}.tut-nav{gap:1px;padding:6px 6px;}.tut-nav-item{padding:2px 7px;line-height:1.4;}.tut-term.empty{display:none;}.tut-term-cred{font-size:14px;margin:0;}.tut-term-name{font-size:11.5px;}.tut-course-chip{font-size:10.5px;white-space:nowrap;}.tut-pill{padding:1px 6px;font-size:11px;}.tut-chips-course{gap:2px;}}',
    '@media (max-width:860px){.tut-open{width:auto;margin:0 0 0 6px;border-radius:999px;display:inline-flex;vertical-align:middle;}}',
    '@media (max-width:600px){.tut-personas{grid-template-columns:1fr;}.tut-stage{height:500px;}.tut-win{bottom:96px;grid-template-columns:1fr;}.tut-nav{display:none;}.tut-input{min-width:44px;}.tut-content{gap:7px;padding:10px 12px;}.tut-box{padding:8px 10px;}.tut-hint{font-size:12px;}.tut-tag{margin-top:4px;}.tut-scheme{min-height:0;padding:6px 8px;}.tut-scheme-res{font-size:12px;}.tut-term{padding:5px 6px;}.tut-term.empty{display:none;}.tut-course-chip{font-size:10.5px;}.tut-caption{height:96px;font-size:13px;}.tut-nav{padding:6px 4px;}.tut-nav-item{font-size:10.5px;padding:4px 5px;}.tut-terms{grid-template-columns:repeat(2,minmax(0,1fr));}.tut-schemes{grid-template-columns:repeat(2,minmax(0,1fr));}.tut-bar-row{grid-template-columns:56px minmax(0,1fr) 96px;}.tut-caption{font-size:13px;}}'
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
  /** 輸入框顯示：空白時顯示「未輸入」（斜體） */
  function setIn(el, v) {
    var s = v === '' || v === null || v === undefined ? '' : String(v);
    el.textContent = s === '' ? '未輸入' : s;
    el.classList.toggle('ph', s === '');
  }
  function pill(kind, text) {
    return h('span', 'tut-pill ' + kind, text || LEVEL_TEXT[kind] || kind);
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

  // ---------- 示範畫面的共用元件 ----------

  /** 畫面框：左側導覽（高亮目前功能）＋右側內容；內容由各場景自行填入 */
  function buildFrame(stage) {
    var win = h('div', 'tut-win');
    var nav = h('div', 'tut-nav');
    var items = NAV.map(function (name, i) {
      return h('div', 'tut-nav-item' + (i === NAV.length - 1 ? ' special' : ''), name);
    });
    items.forEach(function (it) { nav.appendChild(it); });
    var content = h('div', 'tut-content');
    kids(win, [nav, content]);
    stage.insertBefore(win, stage.querySelector('.tut-cursor'));
    return {
      content: content,
      nav: items,
      setActive: function (i) {
        items.forEach(function (it, k) { it.classList.toggle('on', k === i); });
      }
    };
  }

  /** 成績表（期中、期末、出席＋及格線）；回傳可供更新的元素 */
  function gradePanel(content) {
    var box = h('div', 'tut-box');
    var pass = h('span', 'tut-input', String(DC.PASS_LINE));
    box.appendChild(kids(h('div', 'tut-line'), [h('span', 'tut-label', '及格線'), pass]));
    var table = h('table', 'tut-table');
    var thead = h('thead');
    var hr = h('tr');
    ['項目', '權重 %', '分數（可留空）'].forEach(function (x) { hr.appendChild(h('th', null, x)); });
    thead.appendChild(hr);
    table.appendChild(thead);
    var tbody = h('tbody');
    var W = [];
    var S = [];
    DC.ITEM_NAMES.forEach(function (name) {
      var tr = h('tr');
      var wi = h('span', 'tut-input');
      var si = h('span', 'tut-input');
      kids(tr, [h('td', null, name), kids(h('td'), [wi]), kids(h('td'), [si])]);
      tbody.appendChild(tr);
      W.push(wi);
      S.push(si);
    });
    table.appendChild(tbody);
    box.appendChild(table);
    var msg = h('div', 'tut-msg');
    var result = h('div', 'tut-result');
    kids(box, [msg, result]);
    content.appendChild(box);
    return { pass: pass, W: W, S: S, msg: msg, result: result, key: '' };
  }

  /** 依目前的權重與分數更新成績表；計算與文字都來自 core/risk.js（經 core/demo.js） */
  function gradeUpdate(p, ws, ss) {
    ws.forEach(function (w, i) { setIn(p.W[i], w); });
    ss.forEach(function (s, i) { setIn(p.S[i], s); });

    var r = DC.gradeStep(ws.map(Number), ss, DC.PASS_LINE);
    var anyScore = ss.some(function (s) { return s !== ''; });
    var key = r.error ? 'E:' + r.error : [r.level, r.status, r.neededAvg, anyScore].join('|');
    if (key === p.key) return;
    p.key = key;

    p.result.textContent = '';
    if (r.error) {
      p.msg.className = 'tut-msg err';
      p.msg.textContent = r.error;
      return;
    }
    p.msg.className = 'tut-msg';
    p.msg.textContent = '';
    kids(p.result, [pill(r.level), document.createTextNode(' ' + r.message)]);
  }

  // ---------- 游標 ----------

  /**
   * 游標依 track 移動：track 的每一項 {at, el, click} 代表「在 at 毫秒抵達 el」；
   * 抵達前 MOVE_MS 開始移動，click 為 true 時短暫顯示點擊效果。
   */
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

  // ---------- 影片內容（場景） ----------

  /** 下拉框的文字；placeholder 為 true 時以斜體顯示 */
  function setSel(el, text, placeholder) {
    el.textContent = text;
    el.classList.toggle('ph', !!placeholder);
  }

  /** 各科成績示範（v1.26）：三門示範課程，數字由 core/courseGrades.js、gpa.js、strategy.js 計算 */
  var GRADE_DEMO_COURSES = [
    { name: '微積分', credits: 3, category: '必修', scores: ['80', '70', '100'] },
    { name: '通識英文', credits: 2, category: '通識', scores: ['50', '65', '100'] },
    { name: '體育', credits: 1, category: '選修', scores: ['80', '80', '80'] }
  ];
  var PRIORITY_TEXT = { high: '高', mid: '中', low: '低' };

  function gradeDemo() {
    var courses = GRADE_DEMO_COURSES.map(function (c) {
      return {
        name: c.name, credits: c.credits, category: c.category,
        grades: {
          passLine: 60,
          items: [
            { name: '期中考', weight: 30, score: c.scores[0] },
            { name: '期末考', weight: 60, score: c.scores[1] },
            { name: '出席', weight: 10, score: c.scores[2] }
          ]
        }
      };
    });
    var sums = courses.map(function (c) { return root.CourseGradeCore.summarize(c); });
    var gpa = root.GpaCore.gpaOf(sums.map(function (s) { return { score: s.final, credits: s.credits }; }));
    var sim = root.StrategyCore.dropSimulation(courses);
    return { courses: courses, sums: sums, gpa: gpa, sim: sim };
  }

  function buildScenes() {
    DC = root.DemoCore;
    CC = root.CreditCore;
    var EX = DC.EXAMPLE_COURSES;
    var DEPT = DC.EXAMPLE_DEPT;
    var F = DC.figures();
    var NEED_A1 = F.A.finalNeeded;
    var NEED_A2 = F.A.watchNeeded;
    var NEED_A3 = F.A.dangerNeeded;
    var easiest = F.B.easiest[0];
    var easiestAvg = F.B.results.filter(function (r) { return r.name === easiest; })[0].neededAvg;
    var sumC = F.credits;
    var catSum = CC.summarizeCredits(DC.CATEGORY_COURSES);
    function catOf(summary, name) {
      return summary.byCategory.filter(function (r) { return r.category === name; })[0];
    }
    var mustC = catOf(sumC, '必修');
    var genC = catOf(sumC, '通識');
    var catMust = catOf(catSum, '必修');
    var catGen = catOf(catSum, '通識');
    var catElective = catOf(catSum, '選修');

    return [
      // ===== 前導教學 =====
      {
        ch: 0, title: '歡迎使用', duration: 12000,
        subs: [
          { at: 0, text: '歡迎使用「大學生智慧管理助手」' },
          { at: 4500, text: '三種角色，對應三段示範' },
          { at: 9500, text: '中間穿插基本教學' }
        ],
        mount: function (frame) {
          frame.setActive(-1);
          var wrap = h('div', 'tut-personas');
          frame.content.appendChild(wrap);
          var cards = PERSONAS.map(function (p, i) {
            var card = h('div', 'tut-box');
            kids(card, [
              kids(h('div', 'tut-phead'), [h('span', 'tut-badge', p.k), h('span', 'tut-ptitle', p.title)]),
              h('div', 'tut-hint', p.desc),
              h('div', 'tut-tag', '示範影片 ' + (i + 1))
            ]);
            wrap.appendChild(card);
            return card;
          });
          var track = cards.map(function (c, i) { return { at: 1500 + i * 3000, el: c, click: true }; });
          return {
            track: track,
            update: function (t) {
              cards.forEach(function (c, i) { c.classList.toggle('hl', t >= track[i].at); });
            }
          };
        }
      },
      {
        ch: 0, title: '功能總覽與資料位置', duration: 16000,
        subs: [
          { at: 0, text: '左側是各個功能頁，點選即可切換' },
          { at: 8000, text: '資料只存在這台瀏覽器' },
          { at: 13000, text: '不需要登入學校系統' }
        ],
        mount: function (frame) {
          frame.setActive(-1);
          var title = h('div', 'tut-ptitle', '請點選左側的功能頁');
          var desc = h('div', 'tut-hint', '每一頁都只計算這台瀏覽器裡的資料。');
          var local = pill('safe', '資料只存在本機');
          var noLogin = pill('safe', '不需要登入學校系統');
          local.hidden = true;
          noLogin.hidden = true;
          frame.content.appendChild(kids(h('div', 'tut-box'), [title, desc, kids(h('div', 'tut-line'), [local, noLogin])]));
          var track = [
            { at: 2000, el: frame.nav[0], click: true, tab: 0 },
            { at: 5000, el: frame.nav[1], click: true, tab: 1 },
            { at: 8000, el: frame.nav[2], click: true, tab: 2 },
            { at: 11000, el: frame.nav[3], click: true, tab: 3 },
            { at: 14000, el: frame.nav[4], click: true, tab: 4 }
          ];
          return {
            track: track,
            update: function (t) {
              var active = -1;
              track.forEach(function (k) { if (k.at <= t) active = k.tab; });
              frame.setActive(active);
              title.textContent = active >= 0 ? NAV[active] : '請點選左側的功能頁';
              desc.textContent = active >= 0 ? NAV_DESC[active] : '每一頁都只計算這台瀏覽器裡的資料。';
              local.hidden = t < 8000;
              noLogin.hidden = t < 13000;
            }
          };
        }
      },

      // ===== 角色 A 示範 =====
      {
        ch: 1, title: '快要被當：輸入成績，算出期末要多少分', duration: 16000,
        subs: [
          { at: 0, text: '快要被當？先看剩下要考幾分' },
          { at: 3000, text: '輸入期中考：60 分' },
          { at: 7000, text: '再輸入出席：100 分' },
          { at: 11000, text: '期末考要 ' + NEED_A1 + ' 分，才能及格' }
        ],
        mount: function (frame) {
          frame.setActive(2);
          var p = gradePanel(frame.content);
          return {
            track: [
              { at: 2200, el: p.S[0], click: true },
              { at: 6200, el: p.S[2], click: true },
              { at: 10000, el: p.result, click: true },
              { at: 13500, el: p.msg, click: true }
            ],
            update: function (t) {
              gradeUpdate(p, DC.DEMO_WEIGHTS, [typed('60', 2500, t, 110), '', typed('100', 6500, t, 110)]);
            }
          };
        }
      },
      {
        ch: 1, title: '風險預警：分數改變時即時更新', duration: 16000,
        subs: [
          { at: 0, text: '分數一改，立刻重新計算' },
          { at: 3000, text: '期中考 20 分，期末需 ' + NEED_A2 + ' 分（注意）' },
          { at: 7500, text: '出席 0 分，期末需 ' + NEED_A3 + ' 分（警告）' },
          { at: 12500, text: '門檻 70 與 85，可在設定頁調整' }
        ],
        mount: function (frame) {
          frame.setActive(2);
          var p = gradePanel(frame.content);
          return {
            track: [
              { at: 1800, el: p.S[0], click: true },
              { at: 5800, el: p.S[2], click: true },
              { at: 9000, el: p.result, click: true },
              { at: 12500, el: p.pass, click: true }
            ],
            update: function (t) {
              gradeUpdate(p, DC.DEMO_WEIGHTS, [t < 2000 ? '60' : '20', '', t < 6000 ? '100' : '0']);
            }
          };
        }
      },

      // ===== 中段教學：成績設定 =====
      {
        ch: 2, title: '成績設定：權重與及格線', duration: 17000,
        subs: [
          { at: 0, text: '每項權重加總不可超過 100%' },
          { at: 5000, text: '超過時會提示錯誤，不會亂算' },
          { at: 10000, text: '期中、期末、出席的權重都能改' },
          { at: 14500, text: '改回正確的數字，結果就會重算' }
        ],
        mount: function (frame) {
          frame.setActive(2);
          var p = gradePanel(frame.content);
          return {
            track: [
              { at: 1500, el: p.W[0], click: true },
              { at: 3800, el: p.W[1], click: true },
              { at: 8800, el: p.W[1], click: true },
              { at: 12000, el: p.W[2], click: true },
              { at: 15500, el: p.pass, click: true }
            ],
            update: function (t) {
              var w1 = t < 4000 ? 60 : (t < 9000 ? 70 : 60);
              gradeUpdate(p, [30, w1, 10], ['60', '', '100']);
            }
          };
        }
      },

      // ===== 角色 B 示範 =====
      {
        ch: 3, title: '書卷獎：目標 90 分，比較三種方案', duration: 17000,
        subs: [
          { at: 0, text: '先輸入目標總分：90 分' },
          { at: 4300, text: '按「比較方案」，三種方案各算出還需要的分數' },
          { at: 9000, text: easiest + ' 最省力，平均只要 ' + easiestAvg + ' 分' },
          { at: 13500, text: '拿 100 分也達不到，會顯示無法達到目標' }
        ],
        mount: function (frame) {
          frame.setActive(2);
          // 與「目標與方案」頁相同：目標總分、項目表（已取得分數＋各方案權重＋刪除）、按鈕；結果為逐行的色塊
          var SVG_NS = 'http://www.w3.org/2000/svg';
          function icon(name) {
            var s = document.createElementNS(SVG_NS, 'svg');
            s.setAttribute('class', 'icon');
            s.setAttribute('aria-hidden', 'true');
            var u = document.createElementNS(SVG_NS, 'use');
            u.setAttribute('href', '#i-' + name);
            s.appendChild(u);
            return s;
          }
          var SHOWN_SCORES = ['80', '', '100'];
          var target = h('span', 'tut-input');
          var headRow = h('tr');
          ['項目', '已取得分數'].concat(DC.SCHEMES.map(function (s) { return s.name; })).concat(['']).forEach(function (x) {
            headRow.appendChild(h('th', null, x));
          });
          var thead = kids(h('thead'), [headRow]);
          var tbody = h('tbody');
          DC.ITEM_NAMES.forEach(function (name, i) {
            var cells = [
              h('td', null, name),
              kids(h('td'), [h('span', 'tut-input')])
            ];
            cells[1].firstChild.textContent = SHOWN_SCORES[i] === '' ? '未輸入' : SHOWN_SCORES[i];
            if (SHOWN_SCORES[i] === '') cells[1].firstChild.classList.add('ph');
            DC.SCHEMES.forEach(function (s) {
              cells.push(kids(h('td'), [h('span', 'tut-input', String(s.weights[i]))]));
            });
            cells.push(kids(h('td'), [tbtn('刪除', 'tut-btn danger')]));
            tbody.appendChild(kids(h('tr'), cells));
          });
          var table = kids(h('table', 'tut-table'), [thead, tbody]);
          var addBtn = tbtn('＋ 項目', 'tut-btn');
          var cmpBtn = tbtn('比較方案', 'tut-btn primary');
          var resBox = h('div', 'tut-results');
          var resEls = DC.SCHEMES.map(function () {
            var r = h('div', 'tut-result');
            r.hidden = true;
            resBox.appendChild(r);
            return r;
          });
          kids(frame.content, [
            kids(h('div', 'tut-box'), [
              kids(h('div', 'tut-field tut-stack'), [h('span', 'tut-label', '目標總分'), target]),
              table,
              kids(h('div', 'tut-btnrow'), [addBtn, cmpBtn]),
              resBox
            ])
          ]);
          return {
            track: [
              { at: 1500, el: target, click: true },
              { at: 4000, el: cmpBtn, click: true },
              { at: 5500, el: resEls[0], click: true },
              { at: 7000, el: resEls[1], click: true },
              { at: 8500, el: resEls[2], click: true },
              { at: 13500, el: resEls[2], click: true }
            ],
            update: function (t) {
              var typedTarget = typed('90', 1500, t, 200);
              setIn(target, typedTarget);
              var shown = t >= 4000 && typedTarget === '90';
              var cmp = shown ? DC.compareSchemes(90) : null;
              DC.SCHEMES.forEach(function (s, j) {
                var r = cmp && cmp.results ? cmp.results.filter(function (x) { return x.name === s.name; })[0] : null;
                var el = resEls[j];
                el.hidden = !r;
                if (!r) return;
                var cls = r.status === 'needed' ? 'needed' : (r.status === 'achieved' ? 'achieved' : 'impossible');
                var iconName = r.status === 'needed' ? 'alert' : (r.status === 'achieved' ? 'check' : 'x');
                var txt;
                if (r.status === 'needed') txt = s.name + '：剩餘項目平均需要 ' + r.neededAvg + ' 分（已取得 ' + r.earned + ' 分，剩餘權重 ' + r.remainingWeight + '%）';
                else if (r.status === 'achieved') txt = s.name + '：目前已取得 ' + r.earned + ' 分，已達目標。';
                else txt = s.name + '：即使剩餘項目都拿 100 分，仍無法達到目標（目前 ' + r.earned + ' 分）。';
                var best = t >= 9000 && cmp.easiest.indexOf(s.name) !== -1;
                el.className = 'tut-result ' + cls;
                el.textContent = '';
                var span = h('span', null, txt);
                if (best) {
                  var badge = h('span', 'tut-badge');
                  badge.appendChild(icon('star'));
                  badge.appendChild(h('span', null, '最省力'));
                  span.appendChild(badge);
                }
                kids(el, [icon(iconName), span]);
              });
            }
          };
        }
      },

      // ===== 中段教學：學分與課程 =====
      {
        ch: 4, title: '新增課程與學分總覽', duration: 17000,
        subs: [
          { at: 0, text: '在「修課」的「已選課程」填入課程名稱、類別、年級與學期' },
          { at: 4800, text: '按「新增」，已選課程就會更新' },
          { at: 10200, text: '學分總覽：合計 ' + sumC.total + ' 學分，必修 ' + mustC.credits + '（' + mustC.percent + '%）、通識 ' + genC.credits + '（' + genC.percent + '%）' },
          { at: 14000, text: '沒有選修時，選修顯示 0 學分與 0%' }
        ],
        mount: function (frame) {
          frame.setActive(1);
          // 與「已選課程」頁相同：新增課程表單（類別預設「必修」，學分預設 3），下方為已選課程表格
          var nameIn = h('span', 'tut-input');
          var catSel = h('span', 'tut-input tut-select', '必修');
          var crIn = h('span', 'tut-input', '3');
          var gradeSel = h('span', 'tut-input tut-select', '1 年級');
          var semSel = h('span', 'tut-input tut-select', '上學期');
          var addBtn = h('span', 'tut-fakebtn', '新增');
          var form = kids(h('div', 'tut-box'), [
            h('div', 'tut-ptitle', '新增課程'),
            kids(h('div', 'tut-form'), [
              kids(h('div', 'tut-field'), [h('span', 'tut-label', '課程名稱'), nameIn]),
              kids(h('div', 'tut-field'), [h('span', 'tut-label', '類別'), catSel]),
              kids(h('div', 'tut-field'), [h('span', 'tut-label', '學分'), crIn]),
              kids(h('div', 'tut-field'), [h('span', 'tut-label', '年級'), gradeSel]),
              kids(h('div', 'tut-field'), [h('span', 'tut-label', '學期'), semSel]),
              addBtn
            ])
          ]);
          var rowEls = [];
          var tbody = h('tbody');
          for (var k = 0; k < 3; k++) {
            var tr = h('tr');
            tr.hidden = true;
            tbody.appendChild(tr);
            rowEls.push(tr);
          }
          var listTable = kids(h('table', 'tut-table'), [
            kids(h('thead'), [kids(h('tr'), ['課程名稱', '類別', '學分', '學期'].map(function (x) { return h('th', null, x); }))]),
            tbody
          ]);
          var listBox = kids(h('div', 'tut-box'), [h('div', 'tut-ptitle', '已選課程'), listTable]);
          // 學分總覽：與頁面相同的「類別學分占比」區塊
          var ovBox = h('div', 'tut-box');
          ovBox.hidden = true;
          var totalLine = h('div', 'tut-hint', '');
          kids(ovBox, [h('div', 'tut-ptitle', '類別學分占比'), totalLine]);
          var bars = F.credits.byCategory.map(function (c) {
            var fill = h('div', c.category === '通識' ? 'alt' : '');
            var val = h('span', null, '');
            var row = kids(h('div', 'tut-bar-row'), [h('span', null, c.category), kids(h('div', 'tut-bar'), [fill]), val]);
            ovBox.appendChild(row);
            return { cat: c.category, fill: fill, val: val, row: row, pct: c.percent, credits: c.credits };
          });
          kids(frame.content, [form, listBox, ovBox]);

          // 三筆課程的輸入時程；按「新增」後名稱清空，類別與學分維持上一次的設定
          var phases = [
            { end: 2600, name: EX.calculus.name, cat: '必修', cr: '3', nameAt: 900, catAt: 1800, crAt: 2100 },
            { end: 4600, name: EX.dataStructure.name, cat: '必修', cr: '3', nameAt: 3300, catAt: 4000, crAt: 4100 },
            { end: 6600, name: EX.philosophy.name, cat: '通識', cr: '2', nameAt: 5300, catAt: 6000, crAt: 6100 }
          ];
          var rowAt = [2800, 4800, 6800];
          var terms = ['一上', '二上', '一上'];
          var grades = ['1 年級', '2 年級', '1 年級'];
          return {
            track: [
              { at: 900, el: nameIn, click: true },
              { at: 2300, el: crIn, click: true },
              { at: 2600, el: addBtn, click: true },
              { at: 3300, el: gradeSel, click: true },
              { at: 3600, el: nameIn, click: true },
              { at: 4000, el: catSel, click: true },
              { at: 4500, el: addBtn, click: true },
              { at: 5300, el: gradeSel, click: true },
              { at: 5600, el: nameIn, click: true },
              { at: 6000, el: catSel, click: true },
              { at: 6100, el: crIn, click: true },
              { at: 6600, el: addBtn, click: true },
              { at: 9300, el: frame.nav[0], click: true },
              { at: 12500, el: bars[1].row, click: true },
              { at: 15500, el: bars[0].row, click: true }
            ],
            update: function (t) {
              var ph = phases[t < 2600 ? 0 : (t < 4600 ? 1 : 2)];
              var inPhase = t < ph.end;
              setIn(nameIn, inPhase && t >= ph.nameAt ? typed(ph.name, ph.nameAt, t, 180) : '');
              setSel(catSel, t >= ph.catAt ? ph.cat : '必修', false);
              setSel(gradeSel, grades[t >= 5300 ? 2 : (t >= 3300 ? 1 : 0)], false);
              setIn(crIn, inPhase && t >= ph.crAt ? ph.cr : '3');
              rowEls.forEach(function (r, i) {
                r.hidden = t < rowAt[i];
                if (!r.hidden) {
                  r.textContent = '';
                  kids(r, [
                    h('td', null, phases[i].name),
                    h('td', null, phases[i].cat),
                    h('td', null, phases[i].cr),
                    h('td', null, terms[i])
                  ]);
                }
              });
              var overview = t >= 10000;
              listBox.hidden = overview;
              form.hidden = overview;
              ovBox.hidden = !overview;
              frame.setActive(overview ? 0 : 1);
              if (overview) {
                var ramp = clamp((t - 10000) / 1200, 0, 1);
                totalLine.textContent = '總計 ' + sumC.total + ' 學分';
                bars.forEach(function (b) {
                  b.fill.style.width = (b.pct * ramp) + '%';
                  b.val.textContent = b.credits + ' 學分 · ' + b.pct + '%';
                });
              }
            }
          };
        }
      },

      // ===== 角色 C 示範 =====
      {
        ch: 5, title: '成績中位數：規劃學期與學分上限', duration: 14000,
        subs: [
          { at: 0, text: '在「修課」的「已選課程」指定每門課的學期' },
          { at: 3000, text: '每學期的學分自動加總' },
          { at: 6500, text: '一上 7 學分，超過上限 5 就提醒' },
          { at: 8000, text: '上限在「設定」頁逐學期輸入，一上調到 7' },
          { at: 10500, text: '回到修課，提醒就消失' }
        ],
        mount: function (frame) {
          // 「學期規劃」頁與「設定」頁（學期上限）是兩個頁面，影片以切換呈現
          frame.setActive(1);
          var limitIn = h('span', 'tut-input');
          var limitBox = kids(h('div', 'tut-box'), [
            h('div', 'tut-hint', '設定頁：各學期分別設定學分上限（選填）'),
            kids(h('div', 'tut-line'), [h('span', 'tut-label', '一上學分上限（選填）'), limitIn])
          ]);
          var grid = h('div', 'tut-terms');
          var cards = DC.TERMS.map(function (term) {
            var title = h('div', 'tut-term-name', term);
            var sub = h('div', 'tut-term-cred', '');
            var empty = h('div', 'tut-hint', '尚未排課');
            var list = h('div', 'tut-chips-course');
            var card = kids(h('div', 'tut-term'), [title, sub, empty, list]);
            grid.appendChild(card);
            return { term: term, card: card, sub: sub, empty: empty, list: list };
          });
          var chipAt = [3000, 3800, 4800, 5600];
          var chips = DC.PLAN_COURSES.map(function (c) {
            var chip = h('div', 'tut-course-chip', '・' + c.name + '（' + c.credits + '）');
            chip.hidden = true;
            cards.filter(function (x) { return x.term === c.term; })[0].list.appendChild(chip);
            return chip;
          });
          var msg = h('div', 'tut-msg');
          msg.style.whiteSpace = 'pre-line'; // 每則提醒各占一行，與頁面相同
          var planBox = kids(h('div', 'tut-box'), [grid, msg]);
          kids(frame.content, [limitBox, planBox]);
          return {
            track: [
              { at: 2600, el: cards[0].card, click: true },
              { at: 4300, el: cards[1].card, click: true },
              { at: 6200, el: cards[0].card, click: true },
              { at: 7800, el: frame.nav[3], click: true },
              { at: 8600, el: limitIn, click: true },
              { at: 9300, el: frame.nav[1], click: true }
            ],
            update: function (t) {
              var inSettings = t >= 8000 && t < 9500;
              limitBox.hidden = !inSettings;
              planBox.hidden = inSettings;
              frame.setActive(inSettings ? 3 : 1);
              var limit = t < 8600 ? 5 : 7;
              setIn(limitIn, String(limit));
              var visible = DC.PLAN_COURSES.filter(function (c, i) { return t >= chipAt[i]; });
              DC.PLAN_COURSES.forEach(function (c, i) { chips[i].hidden = t < chipAt[i]; });
              var terms = DC.planTerms(visible, limit);
              var warn = [];
              cards.forEach(function (c, i) {
                var tm = terms[i];
                var over = tm.status === 'over';
                c.sub.textContent = tm.credits + ' 學分 ／ 上限 ' + limit + (over ? '（超過）' : '');
                c.empty.hidden = tm.count !== 0;
                c.card.classList.toggle('hl', over);
                if (over) warn.push(tm.term + ' 學分 ' + tm.credits + '，超過上限 ' + tm.limit + ' 學分。');
              });
              msg.className = 'tut-msg' + (warn.length ? ' err' : '');
              msg.textContent = warn.length ? warn.join('\n') : '目前沒有需要注意的事項。';
            }
          };
        }
      },
      {
        ch: 5, title: '學分平衡：類別占比與荒廢提醒', duration: 14000,
        subs: [
          { at: 0, text: '學分總覽依類別加總' },
          { at: 4000, text: '必修 ' + catMust.credits + ' 學分（' + catMust.percent + '%）、通識 ' + catGen.credits + ' 學分（' + catGen.percent + '%）' },
          { at: 8200, text: '沒有選修學分，系統會提醒' },
          { at: 11500, text: '學分平衡，才不會荒廢某一類' }
        ],
        mount: function (frame) {
          frame.setActive(0);
          var box = kids(h('div', 'tut-box'), [h('div', 'tut-ptitle', '類別學分占比'), h('div', 'tut-hint', '總計 ' + catSum.total + ' 學分')]);
          var rows = catSum.byCategory.map(function (c) {
            var fill = h('div', c.category === '通識' ? 'alt' : '');
            var val = h('span', null, '');
            var row = kids(h('div', 'tut-bar-row'), [h('span', null, c.category), kids(h('div', 'tut-bar'), [fill]), val]);
            box.appendChild(row);
            return { c: c, fill: fill, val: val, row: row };
          });
          var msg = h('div', 'tut-msg');
          kids(frame.content, [box, kids(h('div', 'tut-box'), [msg])]);
          var rowOf = function (cat) { return rows.filter(function (r) { return r.c.category === cat; })[0].row; };
          return {
            track: [
              { at: 1000, el: rowOf('必修'), click: true },
              { at: 2600, el: rowOf('通識'), click: true },
              { at: 4000, el: rowOf('選修'), click: true },
              { at: 8000, el: rowOf('選修'), click: true },
              { at: 10500, el: msg, click: true },
              { at: 12500, el: rowOf('必修'), click: true }
            ],
            update: function (t) {
              var ramp = clamp(t / 3000, 0, 1);
              rows.forEach(function (r) {
                r.fill.style.width = (r.c.percent * ramp) + '%';
                r.val.textContent = r.c.credits + ' 學分 · ' + r.c.percent + '%';
              });
              if (t >= 8200 && catElective.credits === 0) {
                msg.className = 'tut-msg err';
                msg.textContent = '尚未修習任何「選修」學分，請確認是否有規劃。';
              } else {
                msg.className = 'tut-msg';
                msg.textContent = '各類別都有學分，才不會荒廢某一類。';
              }
            }
          };
        }
      },

      // ===== 設定與重新播放 =====
      // ===== 各科成績、GPA 與棄保模擬（v1.26） =====
      {
        ch: 6, title: '各科成績、GPA 與棄保模擬', duration: 18000,
        subs: [
          { at: 0, text: '每門課都有自己的成績項目與權重' },
          { at: 4000, text: '權重全部輸入後，才算出最終成績與等第' },
          { at: 8500, text: '依學分加權算出 GPA（示範對照表）' },
          { at: 13000, text: '棄保模擬：假設某科當掉，GPA 會掉多少' },
          { at: 16000, text: '必修或學分高的課，優先保住' }
        ],
        mount: function (frame) {
          frame.setActive(2);
          var d = gradeDemo();
          var box = h('div', 'tut-box');
          var table = h('table', 'tut-table');
          var hr = h('tr');
          ['課程', '學分', '最終成績', '等第', '積點'].forEach(function (x) { hr.appendChild(h('th', null, x)); });
          table.appendChild(kids(h('thead'), [hr]));
          var tbody = h('tbody');
          table.appendChild(tbody);
          var cells = d.courses.map(function (c, i) {
            var fin = h('td', null, '—');
            var lt = h('td', null, '—');
            var gp = h('td', null, '—');
            tbody.appendChild(kids(h('tr'), [h('td', null, c.name), h('td', null, String(c.credits)), fin, lt, gp]));
            return { fin: fin, lt: lt, gp: gp, s: d.sums[i] };
          });
          var gpaLine = h('div', 'tut-result');
          var simMsg = h('div', 'tut-msg');
          var simTable = h('table', 'tut-table');
          kids(box, [table, gpaLine, simMsg, simTable]);
          frame.content.appendChild(box);

          var simBuilt = false;
          function buildSim() {
            var sh = h('tr');
            ['順序', '課程', '優先度', '當掉後 GPA', 'GPA 下降'].forEach(function (x) { sh.appendChild(h('th', null, x)); });
            simTable.appendChild(kids(h('thead'), [sh]));
            var sb = h('tbody');
            simTable.appendChild(sb);
            d.sim.rows.forEach(function (r, i) {
              sb.appendChild(kids(h('tr'), [
                h('td', null, String(i + 1)), h('td', null, r.name), h('td', null, PRIORITY_TEXT[r.priority]),
                h('td', null, r.gpaIfDropped == null ? '—' : String(r.gpaIfDropped)),
                h('td', null, r.deltaGpa == null ? '—' : String(r.deltaGpa))
              ]));
            });
          }

          return {
            track: [
              { at: 2500, el: cells[0].fin, click: true },
              { at: 8000, el: gpaLine, click: true },
              { at: 13500, el: simTable, click: true }
            ],
            update: function (t) {
              var on = t >= 4000;
              cells.forEach(function (x) {
                x.fin.textContent = on ? String(x.s.final) : '—';
                x.lt.textContent = on && x.s.letter ? x.s.letter : '—';
                x.gp.textContent = on && x.s.gp != null ? String(x.s.gp) : '—';
              });
              gpaLine.textContent = t >= 8500 ? 'GPA ' + d.gpa.gpa + '（學分 ' + d.gpa.credits + '）' : '';
              var simOn = t >= 13000;
              simMsg.textContent = simOn ? '目前 GPA ' + d.sim.baseGpa + '；依保住順序排列' : '';
              if (simOn && !simBuilt) { simBuilt = true; buildSim(); }
              if (!simOn && simBuilt) { simBuilt = false; simTable.textContent = ''; }
            }
          };
        }
      },
      {
        ch: 7, title: '設定系所與年級，重新播放', duration: 20000,
        subs: [
          { at: 0, text: '到「設定」選擇學院、系所與年級' },
          { at: 6000, text: '五、六年級為延長修業，功能都能用' },
          { at: 11000, text: '之後按「教學與示範」即可重播' },
          { at: 15500, text: '勾選不再顯示，下次就不會自動跳出' },
          { at: 19000, text: '播完按「確認」，開始使用' }
        ],
        mount: function (frame) {
          frame.setActive(3);
          var college = h('span', 'tut-input tut-select');
          var dept = h('span', 'tut-input tut-select');
          var grade = h('span', 'tut-input tut-select');
          var note = h('div', 'tut-msg', '延長修業（五年級以上）沿用四年級的必修與開課資料，請與系所確認。');
          var check = h('span', 'tut-mockcheck');
          kids(check, [h('b', null, ''), h('span', null, '不再顯示教學與示範')]);
          var setBox = kids(h('div', 'tut-box'), [
            kids(h('div', 'tut-line'), [h('span', 'tut-label', '學院'), college]),
            kids(h('div', 'tut-line'), [h('span', 'tut-label', '系所'), dept]),
            kids(h('div', 'tut-line'), [h('span', 'tut-label', '年級'), grade]),
            note
          ]);
          kids(frame.content, [setBox, kids(h('div', 'tut-box'), [check])]);
          return {
            track: [
              { at: 1500, el: college, click: true },
              { at: 3300, el: dept, click: true },
              { at: 4700, el: grade, click: true },
              { at: 7800, el: note, click: true },
              { at: 11000, el: frame.nav[4], click: true },
              { at: 15000, el: check, click: true }
            ],
            update: function (t) {
              setSel(college, t < 1800 ? '請選擇' : DC.EXAMPLE_COLLEGE, t < 1800);
              setSel(dept, t < 3500 ? '請選擇' : DEPT, t < 3500);
              setSel(grade, t < 5000 ? '2 年級' : '5 年級', false);
              note.hidden = t < 5500;
              check.classList.toggle('on', t >= 15200);
              frame.setActive(t >= 11000 ? 4 : 3);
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

  function setScene(i, t) {
    var sc = st.scenes[i];
    clearFrames();
    st.index = i;
    st.scene = sc;
    st.t = t || 0;
    var frame = buildFrame(DOM.stage);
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
