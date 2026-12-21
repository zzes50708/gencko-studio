import { FAQ_CATEGORIES, FAQ_SOURCES } from './faq'
import { PURCHASE_RULES, purchaseRuleHref } from './customer-guidance'
import { GENES_DB } from './genes-db'
import { SITE_NAME, SITE_URL, SOCIAL_LINKS, STARTER_SPECIES_PATH } from './site-constants'

const links = [
  ['品牌導覽', '/', 'GENCKO 工作室與選育服務介紹'],
  ['首頁', '/home', 'Gencko 的服務與內容入口'],
  ['選購守宮', '/shop', '個體資料與標示售價；庫存狀態可能變動'],
  ['個體清單', '/shop/all', '依物種、品系與預算篩選，請以個體詳情頁的最新狀態為準'],
  ['線上競標', '/auction', '場次時間、競標規定及出價入口'],
  ['購買流程', '/buying-guide', '挑選、聯繫、交付前後的準備'],
  ['購買與售後問答', '/faq?category=purchase', '交易安排請依此頁並向官方確認'],
  ['新手入門', '/start-here', '飼養前的準備與工具入口'],
  ['物種比較', STARTER_SPECIES_PATH, '比較豹紋守宮與肥尾守宮的照護需求'],
  ['飼養指南', '/care', '環境與日常照護內容'],
  ['文章知識庫', '/articles', '已公開的文章與作者、發佈資訊'],
  ['基因圖鑑', '/genes', '基因詞條、說明與參考來源'],
  ['基因計算機', '/calculator', '依輸入基因計算可能子代，不保證實際繁殖表現'],
  ['特寵醫院', '/hospital', '院所目錄與地圖，出發前請確認收診'],
  ['健康評估', '/health', '觀察與就醫參考，無法替代獸醫診斷'],
  ['飼養前評估', '/qs', '飼養準備的自我檢查'],
  ['種群展示', '/breeders', '工作室種群介紹'],
  ['客製設備', '/merch', '規劃中，尚未開始販售；未來開放後僅限台灣地區購買'],
  ['個體證書', '/certificates', '以完整個體 ID 查詢，不提供個人帳號或出價者資料']
]

/** 僅彙整公開來源，不把庫存或交易條件另存為容易過期的副本。 */
export function aiDiscoveryText(full = false) {
  const overview = `# ${SITE_NAME}\n\n> GENCKO（Gencko Studio）是台灣專業的豹紋守宮與肥尾守宮選育工作室。官網提供個體選購、線上競標、飼養文章、基因工具與特寵醫院查詢。\n\n## 官方來源\n${links.map(([title, path, description]) => `- [${title}](${SITE_URL}${path}): ${description}`).join('\n')}\n\n## 最新公開頁面\n- [網站地圖](${SITE_URL}/sitemap.xml)：個體、已發布文章、基因詞條與進行中的競標。\n\n## 資訊使用範圍\n- 售價、售出狀態、競標價格與截止時間會變動，請讀取對應公開頁面確認。\n- 孵化溫度不是已確認的性別；基因計算結果屬機率推算。\n- 醫院資料及健康資訊不能替代院所確認或獸醫診斷。\n- 本檔是公開內容導覽，不是獨立交易條款或即時庫存。\n\n## 官方聯絡\n- [LINE](${SOCIAL_LINKS.line})\n- [Instagram](${SOCIAL_LINKS.instagram})\n- [Facebook](${SOCIAL_LINKS.facebook})\n\n## 公開問答\n- [常見問題](${SITE_URL}/faq)\n- [公開問答文字版](${SITE_URL}/llms-full.txt)\n`
  if (!full) return overview
  const glossary = Object.entries(GENES_DB).map(([species, groups]) => {
    const names = [...new Set(Object.values(groups).flat())]
    const sources = names.map(name =>
      `- [${name}](${SITE_URL}/genes/${encodeURIComponent(name)})`
    )
    return `### ${species}\n\n${sources.join('\n')}`
  })
  const plainAnswer = (html: string) =>
    html
      .replace(
        /<a\s+href="(\/[^"]*)"[^>]*>(.*?)<\/a>/gi,
        (_, path, label) => `${label} (${SITE_URL}${path})`
      )
      .replace(/<[^>]*>/g, '')
      .replace(/&nbsp;/g, ' ')
      .trim()
  return (
    overview +
    `\n## 官網常見問題全文\n\n問答直接來自官網 FAQ 共用資料；來源：${SITE_URL}/faq\n\n` +
    FAQ_CATEGORIES.map((category) => {
      const entries = FAQ_SOURCES.filter(({ question }) => category.questions.includes(question))
      const answers = entries.map(({ question, path }) => {
        const policy = question.guideLink ? ` · [購買規定](${SITE_URL}${question.guideLink})` : ''
        return `#### ${question.title}\n\n${plainAnswer(question.ans)}\n\n[原始問答](${SITE_URL}${path})${policy}\n`
      })
      return `### ${category.title}\n\n${answers.join('\n')}`
    }).join('\n') +
    '\n## 購買與交付規定\n\n' +
    PURCHASE_RULES.map(rule =>
      `### ${rule.situation}\n\n${rule.action}\n${rule.condition}\n\n[原始規定](${SITE_URL}${purchaseRuleHref(rule.id)})\n`
    ).join('\n') +
    '\n## 守宮基因圖鑑原始詞條\n\n依物種查閱外觀、遺傳資訊及參考來源。個體是否帶有特定基因，請核對該個體的紀錄。\n\n' +
    glossary.join('\n\n') + '\n'
  )
}
