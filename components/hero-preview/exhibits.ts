export const exhibits = [
  {
    title: '基因圖鑑',
    label: 'GENETICS',
    detail: '從外觀表現與血系紀錄認識常見守宮基因，先分清楚看得見的特徵與需要查證的背景。',
    to: '/genes'
  },
  {
    title: '種群展示',
    label: 'LINEAGE',
    detail: '從核心種群看見選育方向，認識 Gencko 如何記錄血系與個體表現。',
    to: '/breeders'
  },
  {
    title: '飼養指南',
    label: 'HUSBANDRY',
    detail: '先掌握溫度、水分與餵食節奏，再依物種和個體狀態調整日常照護。',
    to: '/care'
  },
  {
    title: '個體證書',
    label: 'RECORDS',
    detail: '輸入完整的個體 ID，查詢工作室建檔的個體紀錄證書。',
    to: '/certificates'
  },
  {
    title: '選購守宮',
    label: 'COLLECTION',
    detail: '依物種、個體紀錄與自己的飼養條件，找到適合進一步了解的守宮。',
    to: '/shop'
  },
  {
    title: '專欄文章',
    label: 'FIELD NOTES',
    detail: '從繁殖、基因到照護，閱讀工作室整理的實務觀察。',
    to: '/articles'
  },
  {
    title: '基因計算機',
    label: 'PAIRING',
    detail: '用已知配對條件推算可能的基因組合，並保留對未知背景的判讀。',
    to: '/calculator'
  },
  {
    title: '特寵醫院',
    label: 'SUPPORT',
    detail: '依地區查找特寵醫療資訊，並先向院所確認目前的看診範圍。',
    to: '/hospital'
  }
] as const

export const chapters = [
  { title: 'GENCKO', label: 'LEOPARD GECKO', to: '/home', link: '進入首頁' },
  { title: 'PAIR', label: 'GENETIC CROSS', to: '/calculator', link: '基因計算機' },
  { title: 'CARE', label: 'TAIWAN · EXOTIC VETS', to: '/hospital', link: '特寵醫院' },
  { title: 'MORPH', label: 'IRIS & PATTERN', to: '/genes', link: '基因圖鑑' },
  { title: 'LINEAGE', label: 'BREEDING STOCK', to: '/breeders', link: '種群展示' },
  { title: 'SELECT', label: 'THE COLLECTION', to: '/shop', link: '選購守宮' }
]
export const last = chapters.length - 1
