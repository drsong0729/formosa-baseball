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

## 資料夾

| 路徑 | 內容 |
| --- | --- |
| `js/league/` | 聯盟、賽程、選秀、交易、訓練、獎項、教練 |
| `js/match/` | 比賽規則、球的物理、守備與跑壘 |
| `js/view/` | 3D 畫面、人物動作、球場、重播鏡頭 |
| `js/ui/` | 選單、轉播介面、操作 |
| `js/audio/` | 音效、音樂與應援播放 |
| `audio/` | 音訊檔 |

## 存檔

進度存在瀏覽器裡，有三個欄位。換裝置或清除瀏覽資料前，請先到「設定」匯出存檔。

## 第三方授權

- [Three.js](https://threejs.org/) r170（MIT）
- [lz-string](https://github.com/pieroxy/lz-string) 1.5.0（MIT）
- [Barlow Condensed](https://github.com/jpt/barlow)（SIL OFL 1.1）
- [Chiron GoRound TC](https://github.com/chiron-fonts/chiron-go-round-tc)（SIL OFL 1.1，已裁切字集）

授權全文在 `licenses/`。
