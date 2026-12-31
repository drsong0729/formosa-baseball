// 環島征服：11 站的魔王、條件與獎勵（皆為虛構人物）
// k：pit 打他的球（九局下要在三個出局數內逆轉）；bat 守住他領軍的打線（九局上）
export const STAGES = [
  { park: 0, x: 163, y: 38, k: 'pit', n: '石階仔', nick: '士林控球大師', d: 2, lv: 66, m: 'ctl', say: '我的球，專走邊邊角角。你的耐心夠嗎？', p: ['FF', 'CH', 'SL'], it: { n: '大雞排', d: '力量 +8', e: 'pow' } },
  { park: 1, x: 146, y: 58, k: 'bat', n: '阿鐵伯', nick: '新莊鐵工廠重砲', d: 3, lv: 68, m: 'pow', say: '鐵都彎得了，還怕你的直球？', it: { n: '豬血糕', d: '投手抗壓 +12', e: 'men' } },
  { park: 2, x: 118, y: 76, k: 'pit', n: '埤塘怪客', nick: '曲球旋風', d: 2, lv: 72, m: 'cu', say: '看到球往下掉，代表你已經來不及了。', p: ['CU', 'FF', 'CH'], it: { n: '花生糖', d: '選球 +12', e: 'eye' } },
  { park: 3, x: 92, y: 152, k: 'bat', n: '暴風小林', nick: '中部安打製造機', d: 2, lv: 75, m: 'con', say: '好球壞球，我都打得到。', it: { n: '珍珠奶茶', d: '打擊技巧 +8', e: 'con' } },
  { park: 10, x: 72, y: 204, k: 'pit', n: '斗六阿伯', nick: '下勾投仙', d: 2, lv: 78, m: 'sub', say: '少年仔，你看過從地上飛起來的球嗎？', p: ['FT', 'SL', 'SC'], it: { n: '炊仔飯', d: '投手體力全滿', e: 'sta' } },
  { park: 7, x: 82, y: 240, k: 'bat', n: '火車頭', nick: '嘉義快腿軍團', d: 2, lv: 80, m: 'spd', say: '一上壘，你就抓不到我了。', it: { n: '火雞肉飯', d: '全隊速度 +12', e: 'spd' } },
  { park: 4, x: 60, y: 284, k: 'pit', n: '鹽田劍客', nick: '橫掃球名家', d: 3, lv: 83, m: 'st', say: '我的球會轉彎，你的棒子會嗎？', p: ['ST', 'FF', 'FC'], it: { n: '虱目魚粥', d: '控球 +10', e: 'ctl' } },
  { park: 5, x: 84, y: 330, k: 'bat', n: '港口巨人', nick: '南霸天', d: 2, lv: 86, m: 'pow', say: '球飛到湖裡，記得自己去撈。', it: { n: '木瓜牛奶', d: '球速 +8', e: 'vel' } },
  { park: 9, x: 154, y: 312, k: 'pit', n: '太陽少年', nick: '紅土火球', d: 2, lv: 90, m: 'vel', say: '從小在紅土上丟石頭，現在換你接招。', p: ['FF', 'FS', 'SL'], it: { n: '釋迦冰', d: '揮棒時機放寬', e: 'time' } },
  { park: 8, x: 196, y: 204, k: 'bat', n: '浪頭三兄弟', nick: '東海岸強打線', d: 1, lv: 92, m: 'all', say: '第一棒不行，還有第二棒、第三棒。', it: { n: '扁食', d: '變化球威力 +10', e: 'stu' } },
  { park: 6, x: 176, y: 62, k: 'pit', n: '無名', nick: '巨蛋最終魔王', d: 3, lv: 99, m: 'all', say: '你走過全島，才能站到這裡。來吧。', p: ['FF', 'FS', 'ST', 'CU', 'CH'], it: { n: '冠軍便當', d: '投打能力全部 +5', e: 'all' } },
];
// 各站的城市限定球衣：底色、字、配色、褲、帽、帽簷、花紋
export const JERSEY = [
  { n: '陽明山櫻', base: '#FBE6EC', ink: '#B0365E', acc: '#2F6B4A', pants: '#FFFFFF', cap: '#2F6B4A', brim: '#B0365E', p: 'petal' }, { n: '鐵工藍領', base: '#2B4A6B', ink: '#F2C230', acc: '#F2C230', pants: '#D9DEE3', cap: '#1B3048', brim: '#F2C230', p: 'rivet' }, { n: '埤塘綠波', base: '#D9EEE4', ink: '#12594A', acc: '#46A98A', pants: '#FFFFFF', cap: '#12594A', brim: '#46A98A', p: 'wave' },
  { n: '太陽餅金', base: '#FFF0CC', ink: '#8A4B12', acc: '#E39A2B', pants: '#FFF9EC', cap: '#8A4B12', brim: '#E39A2B', p: 'sun' }, { n: '濁水溪墨', base: '#2C2F36', ink: '#E7DCC4', acc: '#B08A54', pants: '#E7DCC4', cap: '#2C2F36', brim: '#B08A54', p: 'wave' }, { n: '阿里山林', base: '#1F5136', ink: '#F4E7C6', acc: '#C8622E', pants: '#F4E7C6', cap: '#173D29', brim: '#C8622E', p: 'mount' },
  { n: '鹽田白霞', base: '#FFFFFF', ink: '#D4577E', acc: '#7FC4D6', pants: '#FFFFFF', cap: '#D4577E', brim: '#7FC4D6', p: 'tile' }, { n: '港都夜光', base: '#0B2447', ink: '#3FE0D0', acc: '#FF7A45', pants: '#C9D6E2', cap: '#0B2447', brim: '#3FE0D0', p: 'wave' }, { n: '臺東日出', base: '#FF9A4D', ink: '#5B1F6E', acc: '#FFD65C', pants: '#FFF4E4', cap: '#5B1F6E', brim: '#FFD65C', p: 'sun' },
  { n: '縱谷稻浪', base: '#CFE7F5', ink: '#1C4E80', acc: '#E8C54A', pants: '#FFFFFF', cap: '#1C4E80', brim: '#E8C54A', p: 'mount' }, { n: '巨蛋王者', base: '#17171C', ink: '#E9C46A', acc: '#E9C46A', pants: '#17171C', cap: '#17171C', brim: '#E9C46A', p: 'tile' },
];
export const SONGN = ['階梯進行曲', '打鐵節拍', '埤塘輪舞', '暴風快板', '溪水大合奏', '小火車出發', '鹽田圓舞', '港口號角', '日出衝鋒', '縱谷奔跑', '冠軍凱歌'];
