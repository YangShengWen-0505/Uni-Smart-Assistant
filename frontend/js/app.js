/*
 * 前端命名空間。所有模組都掛在 window.App 底下，以一般 <script> 依序載入
 * （不使用 ES module，雙擊 HTML 也能執行）。載入順序見 frontend/index.html。
 *
 *   App.dom      lib/dom.js     儲存（localStorage）與 DOM 小工具，不含業務規則
 *   App.state    state.js       共用資料（設定、課程、成績、目標）與跨頁的計算輔助
 *   App.ui.*     ui/*.js        每個頁面或區塊一個模組：init() 綁定事件，render() 重畫
 *   App.main     main.js        啟動順序（最後載入）
 */
window.App = window.App || {};
window.App.ui = window.App.ui || {};
