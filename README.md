# 美食輪盤

定位 → 搜尋方圓 X 公尺（預設 500m）的餐廳 → 依條件篩選 → 輪盤抽一家。

```
手機 (Expo app, app/)  ──POST /search──►  Python 後端 (backend/main.py, FastAPI)  ──►  Google Places API
```

API 金鑰只放在後端，不會出現在 app 裡。

## 篩選條件
價位、食物種類，加上：① 現在營業中 ② 最低星等 ③ 評論數下限 ④ 用餐方式（內用/外帶/外送） ⑤ 不想吃清單（存在手機上）

## 轉盤權重（backend/weights.py）
每家店的格子大小依天氣、時段、心情快問（趕時間／熱或清爽／省錢）和防吃膩紀錄（「就吃這個」）連續相乘決定；篩選頁的「情境」可以模擬雨天晚餐、炎熱中午。

## 1. Google Places 金鑰
1. 到 Google Cloud Console 建專案、綁定帳單（有每月免費額度）。
2. 啟用 **Places API (New)**，建立 API 金鑰，建議限制只能呼叫 Places API。

## 2. 跑後端（Python）
```
cd backend
py -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python test_main.py                       # 篩選與權重的自我檢查
set GOOGLE_PLACES_API_KEY=你的金鑰
uvicorn main:app --host 0.0.0.0 --port 8000
```
瀏覽器開 http://localhost:8000/docs 可以直接試 API（報告截圖好用）。

**TestFlight 一定要把後端部署到 https 網址**（iOS 不允許 http）。本專案用 Render：New → Blueprint → 選這個 repo，會照 `render.yaml` 建立，之後每次推到 main 自動重新部署。

## 3. 跑 app
```
cd app
npm install
copy .env.example .env      # 把網址改成電腦的區網 IP 或 Render 網址
npx expo start
```
- **Android 開發測試**：手機裝 Expo Go，掃 QR code（同一個 Wi-Fi，或用 `npx expo start --tunnel`）。
- **Android 給組員**：`npx eas-cli@latest build --platform android --profile preview`，建好會給 APK 下載連結。
- **iPhone (TestFlight)**：
  1. 在 EAS 設定 `EXPO_PUBLIC_API_URL`（https 的後端網址）。
  2. `npx eas-cli@latest build --platform ios --profile production --auto-submit`，登入 Apple Developer 帳號，建置完成會自動上傳到 TestFlight。
