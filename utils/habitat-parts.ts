export const HABITAT_SIZES = {
  compact: [40, 30, 20],
  wide: [60, 30, 30]
} as const

export type HabitatConfig = {
  mode: 'starter' | 'eco'
  size: keyof typeof HABITAT_SIZES
  floor: 'paper' | 'soil'
}

const labels = {
  tank: '飼養箱',
  substrate: '底材',
  water: '水盆',
  back: '背板',
  hide: '躲避屋',
  heat: '加熱墊',
  thermometer: '溫度計'
} as const
export type HabitatPartId = keyof typeof labels

// 模型、說明與標記只根據當前配置取用設備。切換底材時保留原本的造景。
export function habitatLayout({ mode, size, floor }: HabitatConfig) {
  const natural = mode === 'eco'
  const small = size === 'compact'
  const soil = floor === 'soil'
  const substrate = soil ? '椰纖土' : '廚房紙巾'
  const waterX = natural ? (small ? -1.681 : -2.54) : small ? -1.44 : -2.52
  const waterZ = natural ? (small ? 1.176 : 1.103) : small ? -0.67 : 0.49
  const water = waterZ > 0 ? '左前方' : '左後方'
  const hides = natural
    ? small
      ? '右側沉木下有一座岩洞'
      : '沉木下左右各有一座岩洞'
    : small
      ? '右後方有一座濕躲'
      : '左後方是軟木洞，右後方是濕躲'
  const overview = natural
    ? `灰岩背板前架著沉木，守宮可以沿兩側爬上去。${hides}，水盆放在${water}。`
    : `水盆放在${water}。${hides}。前方留空，方便觀察守宮活動和清理排泄物。`
  const descriptions: Record<HabitatPartId, string> = {
    tank: overview,
    substrate: soil
      ? (natural
          ? '椰纖土沿岩腳堆高，洞口前留出平緩的通道。'
          : '箱底平鋪椰纖土，水盆和濕躲放在平穩處。') + '注意誤食風險，避免整缸持續潮濕。'
      : natural
        ? '廚房紙巾鋪在岩洞和沉木下方。更換時先確認木石穩固，別讓紙巾堵住洞口。'
        : '廚房紙巾平鋪箱底，排泄物容易看見。髒污或沾水時就換掉。',
    water: natural
      ? '水盆放在左前方的平坦處，避開沉木斜坡。換水時一併清掉落入盆中的雜物。'
      : `水盆放在${water}的冷區，與右側加熱墊分開。每天換水，別讓盆水浸濕周圍的${substrate}。`,
    back: '灰岩背板沿後壁延伸，前方的沉木連接兩側岩台。固定木石並封好背板縫隙，避免守宮鑽入。',
    hide: natural
      ? `${hides}，洞口朝前。保留進出空間，另外確認有局部濕潤的躲避處。`
      : `${hides}。濕躲入口朝前，方便守宮進出。頂部的淺水盤用來保濕，飲水另放在左側水盆。`,
    heat:
      (natural
        ? '加熱墊在右側岩洞下方的箱底外側。'
        : '加熱墊在濕躲下方的箱底外側，左側保留冷區。') +
      (soil
        ? '椰纖土厚度會影響熱傳，搭配溫控器並實測土面溫度。'
        : '搭配溫控器，並實測紙巾表面溫度。'),
    thermometer:
      (natural ? '探頭在右前方，避開沉木和岩石。' : '探頭在右側濕躲前方。') +
      `量測${substrate}表面溫度，冷區另量空氣溫度。右側數字是示意值。`
  }
  const parts = (Object.keys(labels) as HabitatPartId[])
    .filter((id) => natural || id !== 'back')
    .map((id) => ({ id, label: labels[id], description: descriptions[id] }))
  return { natural, small, soil, substrate, waterX, waterZ, hides, overview, parts, descriptions }
}
export type HabitatView = 'perspective' | 'front' | 'top' | 'follow'
export type HabitatCommand = {
  serial: number
  type: 'focus' | 'view' | 'zoom' | 'rotate'
  value: string | number
}

// 每張 3:2 備援圖的投影座標以設備 ID 對應，顯示順序變動時不會指到別的設備。
export const HABITAT_POSTER_POINTS = {
  'wide-starter-paper': {
    tank: [10.96, 27.83],
    substrate: [37.09, 71.63],
    water: [24.43, 59.36],
    hide: [65.14, 55.04],
    heat: [61.79, 86.31],
    thermometer: [84.4, 74.43]
  },
  'wide-starter-soil': {
    tank: [10.97, 27.83],
    substrate: [36.91, 67.24],
    water: [24.11, 55.22],
    hide: [65.34, 50.57],
    heat: [61.79, 86.31],
    thermometer: [84.39, 74.43]
  },
  'wide-eco-paper': {
    tank: [9.29, 26.59],
    substrate: [37.17, 73.24],
    water: [19, 66.38],
    back: [50.25, 32.47],
    hide: [57.33, 63.9],
    heat: [64.99, 84.51],
    thermometer: [88.08, 72.02]
  },
  'wide-eco-soil': {
    tank: [9.28, 26.59],
    substrate: [37.03, 68.21],
    water: [18.69, 61.48],
    back: [50.25, 32.47],
    hide: [57.4, 59.1],
    heat: [64.99, 84.51],
    thermometer: [88.08, 72.01]
  },
  'compact-starter-paper': {
    tank: [9.02, 34.66],
    substrate: [35.22, 73.39],
    water: [34.15, 49.5],
    hide: [60.37, 46.71],
    heat: [57.68, 90.64],
    thermometer: [83.99, 72.31]
  },
  'compact-starter-soil': {
    tank: [9.02, 34.66],
    substrate: [34.9, 67.31],
    water: [33.88, 44.18],
    hide: [60.57, 40.63],
    heat: [57.68, 90.64],
    thermometer: [83.99, 72.32]
  },
  'compact-eco-paper': {
    tank: [9.91, 28.96],
    substrate: [35.92, 71.79],
    water: [18.39, 64.78],
    back: [50.24, 36.3],
    hide: [54.58, 59.94],
    heat: [61.86, 83.04],
    thermometer: [87.9, 62.3]
  },
  'compact-eco-soil': {
    tank: [9.9, 28.94],
    substrate: [35.81, 64.32],
    water: [18.13, 57.45],
    back: [50.24, 36.3],
    hide: [54.62, 53.25],
    heat: [61.86, 83.04],
    thermometer: [87.92, 62.29]
  }
} as const
