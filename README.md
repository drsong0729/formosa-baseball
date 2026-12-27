# 全島開打！

3D 職業棒球網頁遊戲。六支球隊、十座球場，可以創造自己的球員打完整個生涯，也可以經營並操作整支球隊。電腦和手機都能玩，會自動切換操作方式。

球隊、隊徽、球員、贊助商、音樂與應援曲皆為原創虛構。

## 在電腦上執行

遊戲使用 ES modules，不能直接雙擊 `index.html`，要用本機伺服器開啟：

```bash
python3 -m http.server 8000
```

再用瀏覽器開啟 http://localhost:8000 。不需要安裝套件，也沒有建置步驟。

## 玩法

- **球員生涯**：創造球員、參加選秀、成長、交易、得獎，退休後可以當教練或進名人堂。
- **球團經營**：管理名單、訓練、交易、選秀與財務，比賽可以操作全隊或單一球員。
- **快速比賽**：選兩隊和球場直接開打。

完整操作方式在遊戲的「設定與操作說明」。

## 天色、風與雨

- 比賽 17:30 開打，天色依月份的日落時間一路變暗到晚上，照明燈會亮起。
- 風速、風向與降雨機率依球場所在地與月份的氣候特性設定（春秋鋒面、梅雨、夏季午後雷陣雨、東北季風），不是氣象單位的逐站統計。風會影響飛球的距離與偏移，室內球場沒有風雨。
- 雨勢會影響控球、守備範圍、失誤與球的彈跳。雨太大會暫停、蓋帆布等雨變小；等不到時依中華職棒規則補述，滿五局裁定比賽，未滿五局保留續打。
- 每種球的轉速依球種特性與投手的球速、球威數值計算。

程式在 `js/match/weather.js`（天氣與風）、`js/view/env.js`（天色）、`js/view/rain.js`、`js/view/tarp.js`、`js/view/dust.js`。

## 投手的緊張感與投手丘會議

- 壘上人數、比分差距與連續失分會讓投手心跳加快，計量條也變快；精神數值高的投手受影響較小。
- 依序是捕手溝通、投手教練上丘、換投。野手與教練暫停各 40 秒、教練暫停一場 3 次（延長賽加 1 次）、同一局第二次上丘必須換投、換投熱身 90 秒，依中華職棒 2026 年比賽辦法與裁判執法手冊。
- 程式在 `js/match/nerve.js`、`js/view/mound.js`；開場與中場表演在 `js/view/show.js`，六隊原創吉祥物在 `js/view/mascot.js`。

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `js/league/` | 聯盟、賽程、選秀、交易、訓練、獎項、教練 |
| `js/match/` | 比賽規則、球的物理、守備與跑壘 |
| `js/view/` | 3D 畫面、人物動作、球場、重播鏡頭 |
| `js/ui/` | 選單、轉播介面、操作 |
| `js/audio/` | 音效、音樂與應援播放 |
| `js/save.js`、`js/cloud.js` | 本機存檔與雲端同步 |
| `js/achieve.js` | 成就與個人紀錄 |
| `audio/` | 音訊檔 |

## 帳號與存檔

- **一日球迷**：沒有登入也能玩全部模式，存檔、紀錄與成就只存在這台裝置的瀏覽器。
- **Google 登入**：存檔、紀錄與成就會同步到雲端，換裝置登入同一個帳號就能接著玩。
- 每個帳號經營一支球團，在「設定」可以重選球隊，球團紀錄會重新計算。
- 生涯模式最多 8 位球員，加入哪一隊由選秀、交易與自由球員市場決定。

### 開啟 Google 登入

這個專案已經接好 Firebase 專案 `formosa-baseball`。如果要換成自己的專案，或改放到別的網址，步驟如下；`js/firebase-config.js` 四個值留空就會關閉 Google 登入。

1. 在 [Firebase 主控台](https://console.firebase.google.com/) 建立專案，新增一個「網頁」應用程式。
2. Authentication → 登入方式 → 啟用 Google。
3. Authentication → 設定 → 授權網域，加入遊戲的網址，例如 `你的帳號.github.io`。
4. 建立 Firestore 資料庫，把 `firestore.rules` 的內容貼到「規則」並發布。
5. 把網頁應用程式的 `apiKey`、`authDomain`、`projectId`、`appId` 填進 `js/firebase-config.js`。

`apiKey` 是公開的識別碼，可以放在網頁裡；資料由 `firestore.rules` 保護，每位玩家只能讀寫自己的存檔。

## 進階數據

打者有 OPS+、ISO、BABIP、BIP%、RC、wOBA、wRC+ 等，投手有 ERA+、FIP、WHIP、LOB%、K/9、BB% 等。算法採國際通用的公開公式，聯盟平均用遊戲裡當季的實際成績，沒有球場校正。程式在 `js/league/adv.js`。

## 第三方授權

- [Three.js](https://threejs.org/) r170（MIT）
- [lz-string](https://github.com/pieroxy/lz-string) 1.5.0（MIT）
- [Barlow Condensed](https://github.com/jpt/barlow)（SIL OFL 1.1）
- [Chiron GoRound TC](https://github.com/chiron-fonts/chiron-go-round-tc)（SIL OFL 1.1，已裁切字集）

授權全文在 `licenses/`。英文裁判喊聲以語音合成模型 [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M)（Apache-2.0）製作。
