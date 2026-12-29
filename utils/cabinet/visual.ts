import { cabinetTextExport } from './export'
import type { CabinetConfiguration } from './config'
import { dimensions, estimate, money } from './planning'
import { CABINET_FINISH } from './config'

function surface(width: number, height: number) {
  const el = document.createElement('canvas')
  el.width = width
  el.height = height
  return el
}
function blob(canvas: HTMLCanvasElement, kind = 'image/png') {
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((file) => (file ? resolve(file) : reject(new Error('無法建立圖片'))), kind, 0.96)
  )
}
function save(data: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(data)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
// A4 單頁直接嵌入高解析 JPEG，避免使用者裝置缺少繁體中文字型。
async function pdf(page: HTMLCanvasElement) {
  const jpg = await blob(page, 'image/jpeg')
  const chunks: Blob[] = []
  const offsets: number[] = []
  let length = 0
  function add(data: string | Blob) {
    const part = typeof data === 'string' ? new Blob([data]) : data
    length += part.size
    chunks.push(part)
  }
  function object(value: string) {
    offsets.push(length)
    add(offsets.length + ' 0 obj\n' + value + '\n')
  }
  add('%PDF-1.4\n')
  object('<< /Type /Catalog /Pages 2 0 R >>\nendobj')
  object('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj')
  object(
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /Image 4 0 R >> >> /Contents 5 0 R >>\nendobj'
  )
  object(
    '<< /Type /XObject /Subtype /Image /Width ' +
      page.width +
      ' /Height ' +
      page.height +
      ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' +
      jpg.size +
      ' >>\nstream'
  )
  add(jpg)
  add('\nendstream\nendobj\n')
  const draw = 'q 595 0 0 842 0 0 cm /Image Do Q\n'
  object('<< /Length ' + draw.length + ' >>\nstream\n' + draw + 'endstream\nendobj')
  const start = length
  add(
    'xref\n0 6\n0000000000 65535 f \n' +
      offsets.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
      'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' +
      start +
      '\n%%EOF'
  )
  return new Blob(chunks, { type: 'application/pdf' })
}
function diagram(c: CabinetConfiguration) {
  const canvas = surface(800, 800),
    ctx = canvas.getContext('2d')!
  const scale = 720 / Math.max(c.dimensions.width, c.dimensions.height)
  ctx.translate(400, 400)
  ctx.scale(scale, scale)
  ctx.translate(-c.dimensions.width / 2, -c.dimensions.height / 2)
  ctx.fillStyle = CABINET_FINISH.color
  ctx.fillRect(0, 0, c.dimensions.width, c.dimensions.height - c.wheelHeight)
  ctx.strokeStyle = '#51483f'
  ctx.lineWidth = 0.25
  ctx.strokeRect(0, 0, c.dimensions.width, c.dimensions.height - c.wheelHeight)
  ctx.fillStyle = '#332e2b'
  ctx.fillRect(3, 3, 7.5, 3.6)
  if (c.wheelHeight)
    for (const x of [2, c.dimensions.width - 5]) ctx.fillRect(x, c.dimensions.height - 6, 3, 6)
  for (let r = 0; r < c.rows; r++)
    for (let k = 0; k < c.columns; k++) {
      const w = c.boxDimensions.width,
        h = c.boxDimensions.height,
        x = 2.5 + k * (w + 0.5),
        y = c.clearances.controlHeight + 2.7 + r * (h + 2.7)
      ctx.fillStyle = c.boxColor === 'smoke' ? '#606058' : '#d6dbd9'
      ctx.fillRect(x, y, w, h)
      ctx.strokeRect(x, y, w, h)
      ctx.fillStyle = '#c34d1a'
      ctx.fillRect(x + w * 0.4, y + 0.8, w * 0.2, 0.5)
    }
  return canvas
}
export async function visualExport(
  kind: string,
  c: CabinetConfiguration,
  shot: HTMLCanvasElement | undefined,
  url: string,
  detail?: HTMLCanvasElement
) {
  const source = shot || diagram(c)
  const isPdf = kind === 'pdf',
    isImage = kind === 'image'
  // 3D 圖片沿用實際取景，直式手機預覽不塞入橫式畫框。
  const snapshot = isImage && shot
  const footerScale = snapshot ? source.width / 1440 : 1
  const footerHeight = Math.round(118 * footerScale)
  const page = snapshot
    ? surface(source.width, source.height + footerHeight)
    : surface(isPdf ? 1785 : 1440, isPdf ? 2526 : isImage ? 1080 : 900)
  const ctx = page.getContext('2d')!
  const width = page.width,
    height = page.height
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const label = (
    s: string,
    x: number,
    y: number,
    size: number,
    bold = false,
    color = '#282421',
    max = width - 168
  ) => {
    ctx.fillStyle = color
    ctx.font = (bold ? '700 ' : '400 ') + size + 'px "Noto Sans TC","Microsoft JhengHei",sans-serif'
    ctx.fillText(s, x, y, max)
  }
  fill('#faf8f4', 0, 0, width, height)
  const boxWidth = isPdf ? width - 168 : isImage ? width : 810
  const boxHeight = isPdf ? 880 : isImage ? height - footerHeight : height
  const primary = detail ? boxWidth - 635 : boxWidth
  const ratio = Math.min(primary / source.width, boxHeight / source.height)
  const y = isPdf ? 250 : 0
  fill('#e9e6e1', isPdf ? 84 : 0, y, boxWidth, boxHeight)
  ctx.drawImage(
    source,
    (isPdf ? 84 : 0) + (primary - source.width * ratio) / 2,
    y + (boxHeight - source.height * ratio) / 2,
    source.width * ratio,
    source.height * ratio
  )
  if (detail) {
    ctx.drawImage(detail, 1080, y + 90, 600, 600)
    label('結構示意', 1300, y + 764, 36, true)
    label('組裝外觀', 142, y + 820, 32, true)
  }
  const title = c.boxLabel + '   /   ' + c.rows + ' 層 × ' + c.columns + ' 抽'
  const name = 'GENCKO-' + c.boxVariant + '-' + c.rows + 'x' + c.columns
  if (isImage) {
    ctx.translate(0, boxHeight)
    ctx.scale(footerScale, footerScale)
    label('GENCKO    /    ' + title, 52, 73, 38, true, '#282421', 770)
    label(dimensions(c), 850, 73, 38, true, '#ad400f', 540)
    save(await blob(page), name + '.png')
    return
  }
  const x = isPdf ? 84 : 862
  label('G E N C K O     /     H A B I T A T', x, 92, isPdf ? 36 : 25, true, '#aa421c')
  label(title, x, isPdf ? 191 : 200, isPdf ? 63 : 46, true, '#24211f', isPdf ? 1350 : 525)
  if (isPdf) {
    const lines = cabinetTextExport(c).text.split('\n').slice(1)
    let top = 1220
    for (const line of lines) {
      label(
        line,
        84,
        top,
        34,
        line.startsWith('櫃體') || line.startsWith('已知'),
        line.startsWith('已知') ? '#a33710' : '#282421'
      )
      top += 62
    }
    fill('#bf451b', 84, 2380, width - 168, 4)
    label(
      'GENCKO STUDIO   /   木製爬櫃配置提案                                     01   /   01',
      84,
      2450,
      31,
      true
    )
    save(await pdf(page), name + '.pdf')
    return
  }
  label('寬 × 深 × 高', x, 270, 28)
  label(dimensions(c), x, 332, 39, true)
  label(c.finish, x, 400, 29)
  label('配件參考小計  ' + money(estimate(c).total), x, 465, 32, true, '#ae400e')
  label('規劃中，尚未販售。櫃體另計。', x, 520, 26)
  const { default: qr } = await import('qrcode')
  const code = surface(300, 300)
  await qr.toCanvas(code, url, { width: 300, margin: 3, errorCorrectionLevel: 'L' })
  ctx.drawImage(code, x, 557)
  label('掃描還原配置', x + 320, 735, 26, true)
  const file = new File([await blob(page)], name + '-preview.png', { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] }) && navigator.userActivation?.isActive) {
    await navigator.share({ files: [file], title, text: title, url })
  } else save(file, file.name)
}
