/*
 * 啟動流程（最後載入）。順序與拆分前相同：
 *   1. 各模組綁定事件（init）
 *   2. 教學與示範影片；播完後才檢查首次設定
 *   3. 依目前資料重畫所有頁面
 * 新增頁面時：在 ui/ 建立模組，並在這裡加入 init；需要重畫的地方呼叫 App.state.refreshCredits()。
 */
(function (App) {
  'use strict';

  var ui = App.ui;

  // 所有表單都不讓瀏覽器真的送出（送出會整頁重新載入，回到剛開網站的狀態）
  document.addEventListener('submit', function (e) { e.preventDefault(); });

  // 依入學學年重算目前年級（每學年自動升級），之後各頁都用這個年級
  App.state.syncGradeFromEnroll();

  ui.nav.init();
  ui.courses.init();
  ui.overview.init();
  ui.target.init();
  ui.risk.init();
  ui.gradebook.init();
  ui.settings.init();
  ui.onboarding.init();
  ui.samples.init();

  // 「教學與示範」按鈕
  document.getElementById('tut-open').addEventListener('click', function () { window.Tutorial.open(); });

  // 每次開啟網站先播放教學與示範（可勾選「不再顯示」）；載入範例後重新整理時則略過
  if (ui.samples.consumeReloadFlag()) ui.onboarding.maybeFirstRun();
  else window.Tutorial.start(ui.onboarding.maybeFirstRun);

  App.state.refreshCredits();
  ui.risk.renderRows();
})(window.App);
