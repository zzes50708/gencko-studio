// 啟用腳本時，瀏覽器把 noscript 解析成一段文字，不能交給 Vue 逐個子節點水合。
export const escapeHtml = (value: unknown) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!
  )

export function basicReadingList(
  title: string,
  rows: { label: string; href?: string; detail?: string }[],
  ordered = false
) {
  if (!rows.length) return ''
  const tag = ordered ? 'ol' : 'ul'
  const items = rows.map(({ label, href, detail }) => {
    const text = escapeHtml(label)
    const link =
      href && /^(?:https:\/\/|\/(?![\/\\]))/i.test(href)
        ? `<a href="${escapeHtml(href)}">${text}</a>`
        : text
    return `<li>${link}${detail ? ' · ' + escapeHtml(detail) : ''}</li>`
  })
  return `<section><h2>${escapeHtml(title)}</h2><${tag}>${items.join('')}</${tag}></section>`
}
