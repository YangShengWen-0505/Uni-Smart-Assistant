/*
 * 小工具：localStorage 讀寫、DOM 建立、訊息與圖示。不含業務規則。
 */
(function (App) {
  'use strict';

  /** 讀取 localStorage（JSON）；讀不到或格式錯誤時回傳 fallback */
  function load(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }

  /** 寫入 localStorage（JSON）；無法儲存時仍可繼續使用 */
  function save(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 無法儲存時仍可使用 */ }
  }

  /** 建立元素；props 的 className / text 有特別處理，其餘當作屬性 */
  function el(tag, props, children) {
    var node = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      if (k === 'className') node.className = props[k];
      else if (k === 'text') node.textContent = props[k];
      else node.setAttribute(k, props[k]);
    });
    (children || []).forEach(function (c) { node.appendChild(c); });
    return node;
  }

  /** 顯示一行訊息（錯誤時加上 err 樣式） */
  function setMsg(node, text, isErr) {
    node.textContent = text || '';
    node.className = 'msg' + (isErr ? ' err' : '');
  }

  /** 圖示：引用頁首圖示集的 symbol（不使用表情符號） */
  function iconEl(name) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(NS, 'use');
    use.setAttribute('href', '#i-' + name);
    svg.appendChild(use);
    return svg;
  }

  App.dom = { load: load, save: save, el: el, setMsg: setMsg, iconEl: iconEl };
})(window.App);
