import { SUPPLEMENT_GUIDANCE } from './customer-guidance'
export const PERSONAS = []

export const ANCHORS = [
  { id: 'env', icon: '🏠', label: '環境' },
  { id: 'food', icon: '🍴', label: '餵食' },
  { id: 'breeding', icon: '🧬', label: '繁殖' },
  { id: 'faq', icon: '❓', label: 'FAQ', href: '/faq' }
]

export const ENV_ITEMS = [
  {
    id: 'tank',
    species: 'leopard',
    icon: '🏠',
    title: '飼養箱',
    spec: '40 × 30 × 20 或 60 × 30 × 30 cm',
    body: '依長、寬、高排列。小缸用來示範新手配置，不能作為成體長期飼養的尺寸建議。',
    note: '利物浦大學列出成體至少 60 × 30 × 30 cm，RSPCA 建議至少 60 × 30 × 40 cm。'
  },
  {
    id: 'substrate',
    icon: '🌾',
    title: '底材',
    spec: '廚房紙巾或椰纖土',
    body: '新手可先用廚房紙巾，方便清潔與觀察排泄；椰纖土有保水性，造景示意不代表需要將全缸打濕。',
    warn: '避免細沙、玉米芯、生態砂、核桃殼粉、碎木屑與松木屑等容易誤吞的底材，以免腸道阻塞。',
    comingArticle: true
  },
  {
    id: 'hides',
    icon: '🏚',
    title: '躲避處',
    spec: '小缸示範一座，大缸分設冷、熱躲',
    body: '小缸只示範基本設備。長期飼養要讓守宮在冷熱兩端都能躲藏，另提供局部濕潤的空間。水盆供飲水使用，不能取代濕躲避處；維持通風並依物種監測濕度。',
    related: ['ART-007']
  }
]

export const TEMP_GRADIENT = {
  cold: { range: '26–28°C', label: '冷區', color: '#3b82f6' },
  middle: { range: '28–30°C', label: '過渡區', color: '#facc15' },
  hot: { range: '30–32°C', label: '熱區腹部加溫', color: '#fb923c' },
  nightMin: '夜間最低 ≥ 22°C',
  danger: '⚠️ 避免冷區過冷或熱點過熱；溫度需結合物種、量測位置與個體狀態判讀，異常時平穩修正',
  related: ['ART-007', 'ART-003']
}

export const CARE_SPECIES = {
  leopard: {
    name: '豹紋守宮',
    humidity: '箱內空氣相對濕度 30–40%；濕躲避處內 70–80%。'
  },
  fatTail: {
    name: '肥尾守宮',
    humidity: '箱內空氣相對濕度約 50–60%；濕躲避處內的數值尚未收錄。'
  }
}

export const FEED_SIZE_GUIDANCE = '餌料尺寸不超過守宮頭部寬度。'
export const SHED_GUIDANCE =
  '不要用工具剝除、硬拉或自行處理眼周。腳趾或尾尖緊勒、變色、腫脹、破皮，或持續閉眼時，請及早聯絡爬蟲獸醫。'

export const FEED_FREQ = [
  { age: '<6月', freq: '每日', qty: '1~2隻', menu: '蟋蟀/杜比亞' },
  { age: '6~12月', freq: '每日', qty: '1隻', menu: '蟋蟀/杜比亞' },
  { age: '>12月', freq: '每週1~2次', qty: '1~2隻', menu: '蟋蟀/杜比亞' }
]

export const FEEDERS = [
  {
    id: 'dubia',
    name: '杜比亞蟑螂',
    tag: '✅ 主食推薦',
    protein: '高',
    fat: '中',
    calcium: '中',
    pros: '營養均衡、易飼養、安靜不會叫、不會爬牆',
    cons: '殼硬不好消化、鈣磷比低，需補充鈣粉'
  },
  {
    id: 'cricket',
    name: '蟋蟀',
    tag: '✅ 主食推薦',
    protein: '高',
    fat: '低',
    calcium: '中',
    pros: '低脂、適口性佳',
    cons: '成體公蟋蟀會叫、跳得快、需注意逃脫，大隻需爆頭餵食'
  },
  {
    id: 'mealworm',
    name: '麵包蟲',
    tag: '⚠️ 偶爾',
    protein: '中',
    fat: '高',
    calcium: '低',
    pros: '便宜易取得',
    cons: '極度依賴腸道填充，否則營養不足，且營養品沾附性不佳'
  },
  {
    id: 'superworm',
    name: '大麥蟲',
    tag: '⚠️ 偶爾',
    protein: '中',
    fat: '極高',
    calcium: '低',
    pros: '誘食性強，一般作開食用',
    cons: '高脂易脂肪肝，幼體禁餵，僅作偶爾零食'
  }
]

export const FEEDER_RELATED = ['ART-004', 'ART-005']

export const SUPPLEMENTS = [
  { name: '0~6月', juvenile: '依純鈣產品標示，餵食時輕裹', adult: '依產品濃度及 UVB 條件安排' },
  { name: '6~12月', juvenile: '依餵食與體況調整', adult: '避免與含 D3 鈣粉重複補充' },
  { name: '1歲以上', juvenile: '依餵食與體況調整', adult: '依產品標示；無法確認時詢問獸醫' },
  { name: '產期母守宮', juvenile: '營養需求另與獸醫確認', adult: '不要自行增加濃度或混用補充品' }
]

export const SUPPLEMENT_WARN = SUPPLEMENT_GUIDANCE
export const SUPPLEMENT_RELATED = ['ART-005']

export const BREEDING_NOTES = [
  '母守宮即使未交配，春季也可能因卵泡發育而產生「空包蛋」，未排出會導致卡蛋。',
  '產卵盒：可用濕潤蛭石或椰纖土，放置於安靜、穩定的角落。',
  '臨產徵兆：腹部明顯鼓脹、頻繁來回探索、挖掘行為。',
  '難產警訊：持續用力卻無法產出、明顯虛弱、泄殖腔脫垂或快速惡化時，立即聯絡爬蟲獸醫，不要等待固定天數或按壓腹部。'
]

export const BREEDING_RELATED = ['ART-011']

export const DANGERS = [
  {
    id: 'sand',
    icon: '⛔',
    title: '用沙 / 細砂底材',
    consequence: '誤食造成腸阻塞，急性致死率高',
    why: '餌料容易沾附底材，或守宮缺鈣時會舔食環境底材。長期吞入後可能在腸道累積造成阻塞。',
    related: []
  },
  {
    id: 'cohab',
    icon: '⛔',
    title: '嚴禁混養（不分公母）',
    consequence: '緊迫、咬傷、斷尾，弱勢個體可能餓死',
    why: '守宮有高度領域性，混養會競爭食物、躲避處與水盆資源，導致慢性壓力。',
    related: ['ART-008']
  },
  {
    id: 'noTherm',
    icon: '⛔',
    title: '加溫墊無控溫器 / 沒有溫度計',
    consequence: '低溫燙傷（腹部黑斑、組織壞死）或環境失溫',
    why: '加溫墊持續輸出無上限，接觸面可能飆破 40°C。沒有溫度計與控溫器時，飼主往往無法即時察覺。',
    related: ['ART-007', 'ART-009']
  },
  {
    id: 'monoDiet',
    icon: '⛔',
    title: '只餵蠟蟲 / 大麥蟲（高脂單一）',
    consequence: '脂肪肝、鈣磷比失衡引發 MBD',
    why: '高脂餌料雖然誘食，但缺乏鈣質與蛋白多樣性，長期會造成代謝病變。',
    related: ['ART-004']
  }
]
