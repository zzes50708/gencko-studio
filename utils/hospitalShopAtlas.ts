// 顏色與類型僅用於可選的街景模擬，店名一律取自同一棟建築內的地圖點。
export const shopSigns = [
  ['convenience', '超商', '#008975', '#ff9a24'],
  ['restaurant', '餐廳', '#ad3425', '#ffc460'],
  ['beverages', '飲品', '#08766b', '#f7c961'],
  ['fast_food', '速食', '#e69a24', '#993420'],
  ['cafe', '咖啡', '#553931', '#e9b881'],
  ['bakery', '烘焙', '#aa363f', '#ffe59a'],
  ['motorcycle', '機車', '#25579d', '#fdc549'],
  ['hairdresser', '美髮', '#315570', '#f07163']
]
export type ShopSign = { name: string; style: number }

// 每格 512 × 256，左上為橫招、左下為櫥窗、右側為直式燈箱。預留邊界避免縮小時滲色。
export const atlasSize = 1024
export const panels = {
  fascia: [4, 4, 416, 78],
  window: [4, 88, 416, 164],
  blade: [426, 4, 82, 248]
}
export type Panel = keyof typeof panels

export function drawShopAtlas(night: boolean, signs: ShopSign[]) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = atlasSize
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  const ink = '#fff9de'
  function text(
    value: string,
    x: number,
    y: number,
    size: number,
    color: string,
    traditional = false
  ) {
    if (!ctx) return
    ctx.font = traditional
      ? `bold ${size}px "DFKai-SB","BiauKai","Noto Serif TC",serif`
      : `900 ${size}px "Microsoft JhengHei","PingFang TC",sans-serif`
    ctx.fillStyle = color
    if (night && color === ink) {
      ctx.shadowColor = '#ffefb6'
      ctx.shadowBlur = 8
    }
    ctx.fillText(value, x, y, x === 238 ? 350 : x === 245 ? 306 : 102)
    ctx.shadowBlur = 0
  }
  const rect = (x: number, y: number, w: number, h: number, color: string) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  signs.forEach(({ name, style }, i) => {
    const [, vertical, color, accent] = shopSigns[style]
    const logo = vertical[0]
    ctx.save()
    ctx.translate((i % 2) * 512, Math.floor(i / 2) * 256)
    const convenience = style === 0
    const classic = i === 1 || i === 4 || i === 5
    rect(0, 0, 512, 256, night ? '#24262b' : '#4d5051')
    rect(2, 2, 420, 82, color)
    if (convenience) {
      rect(2, 10, 420, 61, ink)
      rect(2, 69, 420, 7, accent)
      rect(8, 13, 87, 53, color)
      text(logo, 52, 41, 36, ink)
      text(name, 238, 42, 49, color)
      rect(376, 17, 30, 46, accent)
    } else {
      rect(12, 10, 63, 64, accent)
      text(logo, 44, 44, 49, color)
      rect(84, 8, 326, 3, accent)
      rect(84, 73, 326, 3, accent)
      text([...name].join(' '), 245, 43, name.length > 4 ? 49 : 57, ink, classic)
    }
    rect(424, 2, 86, 252, accent)
    rect(431, 10, 72, 236, convenience ? ink : color)
    const letters = [...vertical.replaceAll('　', '')]
    letters.forEach((char, k) =>
      text(
        char,
        467,
        130 + (k - (letters.length - 1) / 2) * 73,
        61,
        convenience ? color : ink,
        classic
      )
    )
    if (convenience) rect(431, 232, 72, 9, color)

    // 櫥窗內的日光燈、貨架、價卡與門框烘進同一張貼圖。
    const glass = ctx.createLinearGradient(0, 90, 0, 250)
    glass.addColorStop(0, night ? (convenience ? '#fffce1' : '#ffe4ac') : '#90abb2')
    glass.addColorStop(1, night ? (convenience ? '#a8d1ba' : '#b07b55') : '#354c59')
    ctx.fillStyle = glass
    ctx.fillRect(3, 86, 418, 168)
    const stock = [color, '#d48146', '#f8d666', '#72a8ac', '#ede6d0', '#a6583a']
    for (const left of [14, 275]) {
      for (let j = 0; j < (convenience ? 4 : 2); j++) {
        const y = 230 - j * 26
        for (let k = 0; k < 9; k++) {
          const height = 10 + ((k * 3 + i + j) % 9)
          rect(left + k * 14, y - height, 11, height, stock[(k + i + j * 2) % stock.length])
        }
        rect(left, y, 126, 5, night ? '#fff1bc' : '#a5aaa7')
      }
      rect(left, 97, 124, 7, night ? '#fffef4' : '#def1ee')
    }
    if (!convenience) {
      rect(28, 114, 66, 50, ink)
      text(logo, 61, 141, 38, color)
      rect(292, 118, 93, 36, color)
      text(vertical, 338, 138, 28, ink, classic)
    }
    rect(6, 174, 412, 9, color)
    rect(6, 183, 412, 4, accent)
    for (const x of [5, 145, 207, 269, 410]) rect(x, 88, 7, 164, '#273439')
    rect(14, 237, 131, 14, color)
    rect(276, 237, 134, 14, color)
    for (const x of [192, 220]) rect(x, 170, 5, 40, '#f9e6ae')
    if (!night) {
      rect(4, 88, 416, 164, 'rgba(23,51,64,0.24)')
      rect(2, 2, 420, 82, 'rgba(28,33,42,0.1)')
      rect(424, 2, 86, 252, 'rgba(28,33,42,0.15)')
    }
    ctx.restore()
  })
  return canvas
}
