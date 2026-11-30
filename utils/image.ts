/**
 * 處理全站圖片網址
 * 1. 導入 wsrv.nl 進行雲端邊緣壓縮，提升載入速度。
 * 2. 自動將 jsDelivr 網址轉回 GitHub Raw 網址，避免 CDN 互相封鎖或 Timeout。
 *
 * @param url   - 原始圖片網址
 * @param width - 目標寬度（px），依使用情境選擇：
 *   卡片縮圖用 400、文章卡片用 600、詳頁/大圖用 900（預設 800）
 */
export const getCleanUrl = (url?: string | null, width = 800): string => {
  if (!url) return ''

  let target = String(url).trim()

  // 站內圖片由原站直接提供，外部壓縮服務無法解析相對路徑。
  if (/^\/(?!\/)/.test(target)) return target

  // 僅解碼整條被編碼的網址；不可解碼原始檔名中的 %23、%26 等保留字元。
  if (/^https?%3a/i.test(target)) {
    try {
      target = decodeURIComponent(target)
    } catch {
      return ''
    }
  }
  if (/^(?:blob:|data:image\/)/i.test(target)) return target
  if (target.startsWith('//')) target = `https:${target}`
  let parsed: URL
  try {
    parsed = new URL(target)
  } catch {
    return ''
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
    return ''
  // 以真正的主機名稱判斷，避免檔名或查詢字串含 wsrv.nl 時誤判。
  if (parsed.hostname === 'wsrv.nl') return target

  // 處理 Google Drive 格式
  const driveRegex = /file\/d\/([a-zA-Z0-9_-]+)\//
  const match = parsed.hostname === 'drive.google.com' ? parsed.pathname.match(driveRegex) : null
  if (match && match[1]) {
    target = `https://drive.google.com/uc?id=${match[1]}`
  }

  // 將 jsDelivr 轉換為 GitHub 原生直連，避開 jsDelivr 的 503 Timeout
  if (parsed.hostname === 'cdn.jsdelivr.net') {
    const github = parsed.pathname.match(/^\/gh\/([^/]+)\/([^/@]+)(?:@([^/]+))?\/(.+)$/)
    if (github)
      target = `https://raw.githubusercontent.com/${github[1]}/${github[2]}/${github[3] || 'HEAD'}/${github[4]}${parsed.search}`
  }

  // wsrv.nl 官方建議：拿掉前綴的 https:// 可以降低解析錯誤率
  target = target.replace(/^https?:\/\//, '')

  // 交由壓縮伺服器處理（依傳入的 width 動態調整尺寸、轉 WebP、畫質 80%）
  const safeWidth = Number.isFinite(width) ? Math.min(4096, Math.max(32, Math.round(width))) : 800
  return `https://wsrv.nl/?url=${encodeURIComponent(target)}&w=${safeWidth}&output=webp&q=80`
}

/** 只為外部可縮放圖片產生候選，站內靜態檔交由原站處理。 */
export const getImageSrcset = (url?: string | null, widths = [200, 400, 800, 1200]) => {
  if (!url || /^\/(?!\/)/.test(url)) return undefined
  return (
    [...new Set(widths.filter((width) => Number.isInteger(width) && width >= 32 && width <= 4096))]
      .sort((a, b) => a - b)
      .map((width) => {
        const source = getCleanUrl(url, width)
        try {
          const parsed = new URL(source)
          if (parsed.hostname !== 'wsrv.nl') return ''
          // 保留檔名原有的 %20；URLSearchParams 會改成 +，部分圖片代理會視為不同檔名。
          const resized = /([?&])w=/.test(source)
            ? source.replace(/([?&])w=[^&]*/, `$1w=${width}`)
            : `${source}${source.includes('?') ? '&' : '?'}w=${width}`
          return `${resized.replace(/ /g, '%20').replace(/,/g, '%2C')} ${width}w`
        } catch {
          return ''
        }
      })
      .filter(Boolean)
      .join(', ') || undefined
  )
}

/** Recover the public origin behind the image proxy without decoding signed paths/queries. */
export function getDirectImageUrl(value?: string | null): string {
  let target = String(value || '').trim()
  for (let depth = 0; depth < 4; depth++) {
    if (/^\/(?!\/)/.test(target)) return depth === 0 ? target : ''
    if (/^(?:blob:|data:image\/)/i.test(target)) return depth === 0 ? target : ''
    if (/^https?%3a/i.test(target)) {
      try {
        target = decodeURIComponent(target)
      } catch {
        return ''
      }
    }
    if (/^[a-z][a-z\d+.-]*:/i.test(target) && !/^https?:/i.test(target)) return ''
    if (target.startsWith('//')) target = `https:${target}`
    else if (!/^https?:\/\//i.test(target)) target = `https://${target}`
    let parsed: URL
    try {
      parsed = new URL(target)
    } catch {
      return ''
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password)
      return ''
    const host = parsed.hostname.toLowerCase()
    if (host === 'wsrv.nl') {
      target = parsed.searchParams.get('url') || ''
      if (!target) return ''
      continue
    }
    // A public image fallback must not initiate requests to local network services.
    if (
      !host.includes('.') ||
      host === 'localhost' ||
      host.endsWith('.localhost') ||
      host.endsWith('.local') ||
      host.includes(':') ||
      /^(?:127\.|10\.|0\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(host)
    )
      return ''
    return parsed.href
  }
  return ''
}

/** Native image users can share the same one-way proxy-to-origin fallback. */
export function tryImageOrigin(image?: HTMLImageElement | null): boolean {
  if (!image) return false
  const source = image.getAttribute('src') || ''
  const origin = getDirectImageUrl(source)
  if (!origin || origin === source || origin === image.src) {
    // An event queued by the replaced request must not hide the new image.
    return Boolean(origin && image.currentSrc && image.currentSrc !== image.src)
  }
  image.removeAttribute('srcset')
  image.src = origin
  return true
}
