// 購買、交接與售後共用規則；頁面不得另寫相反期限。
const responseHours = 24
const depositPercent = 50
const reservationDays = 14
const recording = '開箱請全程錄影'
const reportDeadline = `收件後 ${responseHours} 小時內`
const delivery = '提供宅配及預約面交，面交以新北三重為主'
const deliveryCondition = '交付日期、運費與包裝安排請在付款前確認'
const deposit = `支付 ${depositPercent}% 訂金可保留 ${reservationDays} 天`
const balance = '請在保留期限內補足尾款，逾期未補足的訂金不予退還'
const transportResolution =
  '開箱錄影確認運送過程死亡，可全額退款或協議補寄等值個體；運送過程斷尾退還 50% 款項。'
const defects =
  '事前未告知的個體缺陷，提供開箱錄影確認後可退款；已明確告知的缺陷，不能以同一事項要求退款。'

export const PURCHASE_POLICY = {
  responseHours,
  depositPercent,
  reservationDays,
  recording,
  reportDeadline,
  preparation: `${recording}；個體到貨有異常，請於${reportDeadline}透過官方 LINE 回報，並保留影片與照片。`,
  shipping: `${delivery}。${deliveryCondition}。`,
  transport: `${transportResolution}請於${reportDeadline}回報。`,
  defects,
  color: '幼體至成體發色有個體差異；未達預期的發色不作為退換貨理由。其他異常依購買與售後規定處理。',
  reservation: `${deposit}。${balance}。`,
  health: '上架及出貨前確認個體進食、排便與可觀察狀態穩定。這些觀察不等同醫療檢查或未來健康保證。',
  evidence:
    '基因與性別依目前繁殖及個體紀錄標示；孵化溫度只作參考，不保證性別。購買前可索取最新照片、影片及已建檔資料。'
} as const

export const PURCHASE_RULES = [
  {
    id: 'pre-shipment',
    situation: '出貨前確認',
    action: `${PURCHASE_POLICY.health}${PURCHASE_POLICY.evidence}`,
    condition: '詢問時附個體 ID，付款前確認目前可購買狀態及已建檔資料。'
  },
  {
    id: 'delivery',
    situation: '交付方式',
    action: `${delivery}，並事先確認可收件時間。`,
    condition: `${deliveryCondition}。`
  },
  {
    id: 'reservation',
    situation: '訂金與保留',
    action: `${deposit}。`,
    condition: `${balance}。`
  },
  {
    id: 'unboxing',
    situation: '開箱與回報',
    action: `收件${recording}，確認個體狀態。若有異常，保留影片與照片並透過官方 LINE 回報。`,
    condition: `異常於${reportDeadline}回報。`
  },
  {
    id: 'transport-issues',
    situation: '運送異常',
    action: transportResolution,
    condition: `保留開箱影片，於${reportDeadline}透過官方 LINE 回報。`
  },
  {
    id: 'defects',
    situation: '已告知與未告知缺陷',
    action: defects,
    condition: `收件發現異常時，請保留開箱影片並於${reportDeadline}回報。`
  },
  {
    id: 'color',
    situation: '發色差異',
    action: '如在意未來發色，可於購買前索取最新影像或考慮已發色的成體。',
    condition: PURCHASE_POLICY.color
  }
] as const

export const purchaseRuleHref = (id: (typeof PURCHASE_RULES)[number]['id']) => `/buying-guide#${id}`

export const PREPARATION_ITEMS = [
  '飼養箱',
  '底材',
  '加熱設備',
  '溫控器',
  '溫度計',
  '濕度計',
  '冷、熱區躲避屋',
  '濕躲避處',
  '水盆',
  '餌料',
  '純鈣粉',
  '適用的營養補充品'
]

export const SUPPLEMENT_GUIDANCE =
  '鈣粉分為純鈣與含 D3 配方，兩者不能直接套用同一頻率。依產品濃度、UVB 使用、年齡及體況安排 D3 與綜合維生素；避免重複補充，無法確認時請攜帶產品標示詢問爬蟲獸醫。'
