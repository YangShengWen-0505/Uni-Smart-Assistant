---
version: alpha
name: 大學生智慧管理助手 營運面板
description: 校園學習工具的本機面板。暖紙色背景、墨色導覽欄、細邊框；決策與例外優先，狀態一律搭配文字。依 auto-publish-product/10_Dashboard 的設計規範調整。
colors:
  primary: "#221B17"
  on-primary: "#FFF9F1"
  accent: "#C99349"
  neutral: "#F4F0EA"
  paper: "#FFFCF7"
  surface: "#FFFFFF"
  border: "#E4DCD2"
  track: "#ECE6DD"
  muted: "#6F655E"
  attention: "#A84D32"
  attention-soft: "#F6E4DC"
  success: "#347A5A"
  success-soft: "#E4F1E7"
  danger: "#A33F3F"
  danger-soft: "#F5E1E1"
  nav: "#221B17"
  nav-text: "#EDE6DC"
typography:
  body:
    fontFamily: ui-sans-serif, system-ui, -apple-system, Segoe UI, Microsoft JhengHei, PingFang TC, sans-serif
    fontSize: 15px
    lineHeight: 1.6
  title:
    fontFamily: ui-sans-serif, system-ui, -apple-system, Segoe UI, Microsoft JhengHei, PingFang TC, sans-serif
    fontSize: 1.4rem
    fontWeight: 800
    letterSpacing: -0.03em
  section-title:
    fontFamily: ui-sans-serif, system-ui, -apple-system, Segoe UI, Microsoft JhengHei, PingFang TC, sans-serif
    fontSize: 1rem
    fontWeight: 700
  hint:
    fontFamily: ui-sans-serif, system-ui, -apple-system, Segoe UI, Microsoft JhengHei, PingFang TC, sans-serif
    fontSize: 0.84rem
rounded:
  control: 10px
  card: 16px
  pill: 999px
spacing:
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  page: 28px
components:
  page:
    backgroundColor: "{colors.neutral}"
    textColor: "{colors.primary}"
  sidebar:
    backgroundColor: "{colors.nav}"
    textColor: "{colors.nav-text}"
    padding: 22px 12px
  nav-item-selected:
    backgroundColor: "rgba(255, 249, 241, 0.1)"
    textColor: "#FFF9F1"
  card:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.card}"
    padding: 20px
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    rounded: "{rounded.control}"
    height: 36px
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.primary}"
    rounded: "{rounded.control}"
    height: 36px
  button-danger:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    height: 36px
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.primary}"
    rounded: "{rounded.control}"
    height: 36px
  progress-track:
    backgroundColor: "{colors.track}"
    rounded: "{rounded.pill}"
    height: 10px
  progress-fill:
    backgroundColor: "{colors.accent}"
    rounded: "{rounded.pill}"
    height: 10px
  result-watch:
    backgroundColor: "{colors.attention-soft}"
    textColor: "{colors.attention}"
    rounded: "{rounded.control}"
    padding: 11px 14px
  result-ok:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    rounded: "{rounded.control}"
    padding: 11px 14px
  result-danger:
    backgroundColor: "{colors.danger-soft}"
    textColor: "{colors.danger}"
    rounded: "{rounded.control}"
    padding: 11px 14px
  tag-ok:
    backgroundColor: "{colors.success-soft}"
    textColor: "{colors.success}"
    rounded: "{rounded.pill}"
    padding: 2px 9px
  tag-muted:
    backgroundColor: "{colors.track}"
    textColor: "{colors.muted}"
    rounded: "{rounded.pill}"
    padding: 2px 9px
---

## Overview

這是一個本機使用的學習面板，用來回答三個問題：這學期修了多少、還缺什麼、下一步要做什麼。介面要安靜、可掃視，數字與狀態一眼可讀。

沒有裝飾性的插圖、漸層、陰影、遠端字型或表情符號。文案使用完整、直接的繁體中文，不寫對話式的句子。

## Colors

- **primary（墨色）**：導覽欄、主要按鈕、重要文字。
- **neutral（紙色背景）**與 **paper（卡片）**：兩層暖色，形成層次。
- **accent（金色）**：目前所在頁、進度條的填色。
- **attention、success、danger**：只表示狀態（需要注意、正常、不符合），並且一定搭配文字，不只靠顏色。
- **muted（灰褐）**：說明文字與次要資訊。

## Typography

使用作業系統提供的無襯線字體，不載入遠端字型，確保離線可用。標題用 800 與較緊的字距建立層級，內文 15px、行高 1.6。說明文字固定 0.84rem。

## Layout

- 寬螢幕（860px 以上）：左側固定墨色導覽欄（232px），右側為內容區，最大寬度 920px。
- 窄螢幕（859px 以下）：導覽欄移到上方，為一排可橫向捲動的按鈕。
- 導覽有 4 個主頁：學分總覽、修課（已選課程含週課表、學期規劃）、成績（及格風險、目標與方案）、設定。子頁以圓角膠囊按鈕切換。
- 每頁是一個畫面，由數張卡片組成，卡片之間間距 14px。
- 順序：決策在前（學分概況、提醒），細節在後（每學期、必修、通識、類別占比）。

## Elevation & Depth

只用 1px 的暖色邊框區分層次，不使用陰影。

## Shapes

卡片 16px 圓角，控制項 10px，狀態與計數用膠囊形。圓角用於分組，不是裝飾。

## Motion & Micro-interaction

只有短暫的狀態變化：導覽項目背景與進度條寬度的過渡（120–250ms）。焦點以 2px 的金色外框顯示。不做彈跳或持續動畫。

## Voice & Content Strategy

- 說結論，再說原因：例如「已修 1 / 5 門（20%）」「尚差 123 學分」。
- 每個提醒都附上下一步，例如「尚未修習任何通識學分，請確認是否有規劃」。
- 不使用「幫你」「替你」「一次看」之類的口語行銷句。
- 專有名詞保留原文（例如 esquery、localStorage）。

## Components

- **nav-item-selected**：目前頁，墨色底加金色左側線；窄螢幕時改為金色底的膠囊按鈕。
- **button-primary**：每個區塊最多一個，用於最主要的動作（加入、計算）。
- **button-secondary**：次要動作（載入範例、恢復預設）。
- **button-danger**：刪除與清空，只用於會失去資料的動作。
- **result-***：左側色條加淡色底，附一行說明。例：「衝堂」「超過上限」。
- **tag-***：膠囊標籤，用於每學期狀態、必修缺漏、通識領域。
- **progress**：灰色軌道加金色填色，只用於已修比例。
- **週課表**：表格，每格顯示課名與教室；衝堂的格子用 danger-soft 底色。

## Iconography

- 24×24 線條圖示，stroke 寬 2，圓頭，顏色跟隨文字。
- 圖示集放在頁首的 SVG `<symbol>` 中，以 `<use>` 引用，離線可用。

## Do's and Don'ts

Do：
- 讓下一個要做的事在第一個畫面可見。
- 每個狀態同時使用圖示或文字，不只用顏色。
- 數字使用等寬數字，欄位對齊。
- 空狀態說明原因與下一步。

Don't：
- 不用表情符號（emoji）。
- 不在畫面上顯示內部需求編號（例如 US-006）。
- 不載入遠端字型或外部圖示庫。
- 不用陰影、漸層或裝飾插圖。
