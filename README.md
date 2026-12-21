# 今天一天夠累了，就讓我來幫你想要吃什麼吧

結合 **生成式 AI（Google Gemini）自然語言條件解析** 與 **OpenStreetMap（Overpass API）即時定位篩選** 的純前端吃飯決策小工具。免後端、免打包，可直接部署至 **GitHub Pages**。

## ✨ 核心功能

1. **定位與地圖選位備案**
   - 支援瀏覽器 Geolocation API 要求定位權限，顯示精準度與目前座標。
   - 若使用者拒絕授權、定位失敗或想查詢其他區域，可直接開啟「**點地圖設位置**」在 Leaflet 互動地圖上點擊設定搜尋中心。
2. **生成式 AI 自然語言條件解析（含 Structured Output）**
   - 直接輸入台灣口語需求，例如：`200元內、走路10分鐘、現在有開、不要辣`、`清爽不油膩的日式或湯品`。
   - 填入自己的 **Google Gemini API Key**（僅儲存於瀏覽器 `localStorage`，絕不硬編碼於原始碼中），即啟用真實 LLM 結構化 JSON 解析。
   - 若未填入 Key 或 API 暫時失敗（額度上限／網路異常），自動無縫切換至**規則式降級解析器**，維持完全相同的輸出 Schema。
   - 內建可摺疊的 **「檢視解析 JSON / System Prompt 設計」** 檢視器，方便展示 Prompt Engineering 與結構化輸出。
3. **誠實公開圖資策略（OpenStreetMap Overpass API）**
   - 支援多組 Overpass 公開鏡像伺服器自動切換與快取，避免單一節點忙碌造成失敗。
   - OpenStreetMap 原生無 Google 星等評分與精確價位，系統**誠實標示為「未提供」**，絕不偽造假評分，並改以透明的「**需求匹配度 %**」與命中理由輔助排序。
   - 可一鍵切換至 **「完整示範資料」**（動態以目前位置為中心生成 18 間模擬店家），完整展示星等、價位預算、風味與營業時間篩選。
   - 進階篩選提供「嚴格模式」開關，讓使用者自行決定是否排除缺欄位的真實店家。
4. **雙向聯動地圖、卡片清單與隨機抽籤**
   - 桌機版左清單＋右地圖雙欄同步高亮，手機版提供「清單 / 地圖」分頁切換。
   - 每間店家皆附一鍵 **Google 地圖步行導航**（示範模式為搜尋類似店家）與 OSM 原始圖資連結。
   - 內建 **「🎲 幫我抽一間」** 減速轉盤抽選彈窗，從目前符合條件的結果中幫你做最後決定。

## 🗂️ 專案架構

```text
what-to-eat-ai/
├── index.html          # 主畫面與彈窗結構（語意化 HTML）
├── styles.css          # 暖系輕日系 RWD 樣式系統
├── js/
│   ├── constants.js    # 料理分類、快速範例、Gemini System Prompt
│   ├── location.js     # Geolocation API、距離與步行時間計算、導航連結
│   ├── overpass.js     # Overpass API 多鏡像查詢、快取與 opening_hours 解析
│   ├── sampleData.js   # 動態偏移的完整示範資料（明確標註非真實店家）
│   ├── parser.js       # Gemini API Structured JSON 解析 + 規則式降級引擎
│   ├── filterEngine.js # 條件過濾與透明需求匹配度計算
│   ├── map.js          # Leaflet 互動地圖、選位模式與標記聯動
│   └── app.js          # 狀態管理、UI 渲染與互動事件
└── README.md
```

## 🚀 本機測試方式

因為本專案使用原生 ES Modules（`<script type="module">`），請透過簡易本機伺服器開啟，不要直接雙擊 `index.html`：

- **最推薦（VS Code）**：安裝擴充套件 **Live Server**，對 `index.html` 按右鍵 → **Open with Live Server**。
- **使用 Python**（若本機已安裝 Python）：
  ```powershell
  cd C:\Users\User\.gemini\antigravity\scratch\what-to-eat-ai
  python -m http.server 8000
  ```
  打開瀏覽器前往 `http://localhost:8000` 即可使用（`localhost` 下瀏覽器也允許測試定位權限）。
- **直接上線預覽**：直接推送到 GitHub 並開啟下方 **GitHub Pages**，即可獲得正式公開 HTTPS 網址。

## 🌐 部署到 GitHub Pages（取得公開 HTTPS 網址）

1. 在 GitHub 建立一個新的 **Public** repository（例如 `what-to-eat-ai`）。
2. 將此資料夾內所有檔案上傳／push 到 `main` 分支根目錄。
3. 進入該 repo 的 **Settings → Pages**。
4. **Build and deployment** 選擇：
   - Source：`Deploy from a branch`
   - Branch：`main` / `/ (root)`
5. 按下 **Save**，等待約 1 分鐘即可取得公開 HTTPS 網址：
   `https://<你的GitHub帳號>.github.io/what-to-eat-ai/`
   （HTTPS 環境下瀏覽器定位權限可正常運作！）

## 🔐 隱私與安全說明

- 本專案為純前端靜態網頁，**不會在程式碼中內建任何 API Key**。
- 使用者選填的 Gemini API Key 只會儲存在瀏覽器本機 `localStorage`，並可隨時在「AI 設定」中一鍵清除。
- 未填寫 Key 時仍可完整體驗所有地圖、定位、條件篩選與規則式自然語言解析功能。
