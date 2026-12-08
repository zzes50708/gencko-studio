import { describe, expect, it } from 'vitest'
import { FAQ_CATEGORIES, FAQ_DATA } from '../utils/faq'
import { PURCHASE_RULES } from '../utils/customer-guidance'
import { FEED_SIZE_GUIDANCE } from '../utils/care'

const category = (id) => FAQ_CATEGORIES.find((item) => item.id === id)
const question = (categoryId, title) =>
  category(categoryId).questions.find((item) => item.title === title)

describe('FAQ 文案、連結與政策內容', () => {
  it('保留三分類共 31 題並移除答案 inline style', () => {
    expect(FAQ_CATEGORIES).toHaveLength(3)
    expect(FAQ_DATA).toHaveLength(31)
    expect(FAQ_DATA.some((item) => item.ans.includes('style='))).toBe(false)
  })

  it('選購功能說明使用新版控制文字與正確連結', () => {
    expect(question('website', '如何收藏心儀的守宮？').ans).toContain('點擊「收藏」')
    const compare = question('website', '如何同時比較多隻守宮？').ans
    expect(compare).toContain('點擊「加入比較」')
    expect(compare).toContain('前往比較（N）')
    expect(compare).toContain('href="/shop"')
    expect(compare).not.toContain('href="/auction"')
  })

  it('守宮介紹直接連到新手頁的物種比較區', () => {
    expect(question('gecko', '守宮是什麼？').ans).toContain('href="/start-here#guide-species"')
  })

  it('會員說明區分 LINE 出價、Google 管理與本機資料', () => {
    const login = question('website', '如何登入會員？支援哪些登入方式？').ans
    expect(login).toContain('LINE 登入')
    expect(login).toContain('Google 登入')
    expect(login).toContain('不會隨登入帳號同步')
    expect(login).toContain('新的競標出價僅限 LINE 帳號')
    expect(login).toContain('Google 保留管理員登入與歷史競標紀錄查閱')
    expect(login).toContain('首次出價前須向官方帳號傳送一次驗證碼')
  })

  it('套用健康上架說明、50% 訂金與孵化性別機率', () => {
    expect(question('purchase', '購買前的須知與權益？（必讀）').ans).toContain('附上個體 ID')
    expect(question('purchase', '可以先付訂金保留個體嗎？').ans).toContain('50% 訂金')
    const sex = question('purchase', '性別判斷準確率如何？').ans
    expect(sex).toContain('孵化溫度')
    expect(sex).toContain('仍不保證性別')
  })

  it('購買短答各自對應主規定，收件期限與競標付款分開', () => {
    const purchase = category('purchase').questions
    expect(purchase.every((item) => item.guideLink?.startsWith('/buying-guide#'))).toBe(true)
    for (const { guideLink } of purchase)
      expect(PURCHASE_RULES.some((rule) => guideLink === `/buying-guide#${rule.id}`)).toBe(true)

    const transport = question('purchase', '運送風險與退款機制為何？')
    expect(transport.ans).toContain('收件後 24 小時內')
    expect(transport.guideLink).toBe('/buying-guide#transport-issues')
    expect(PURCHASE_RULES.map((rule) => `${rule.action}${rule.condition}`).join('')).not.toMatch(
      /得標|結標/
    )
    expect(question('website', '如何參與線上競標？').ans).toContain('最終結標後 24 小時內付款')
  })

  it('照護短答提供物種適用條件與直達規格的深連結', () => {
    const environment = question('gecko', '飼養箱需要多大？溫度要設定幾度？').ans
    expect(environment).toContain('href="/care#env"')
    expect(environment).toContain('href="/care#temp"')
    expect(question('gecko', '守宮底材怎麼選？哪些不能用？').ans).toContain('href="/care#env"')
    const feeding = question('gecko', '豹紋守宮吃什麼？多久餵一次？').ans
    expect(feeding).toContain(FEED_SIZE_GUIDANCE)
    expect(feeding).toContain('href="/care#food"')
    const mbd = question('gecko', '代謝性骨病（MBD）是什麼？怎麼預防？').ans
    expect(mbd).toContain('href="/care#food"')
    expect(mbd).toContain('可能增加發生風險')
    expect(mbd).toContain('請儘快諮詢特寵獸醫')
    expect(mbd).not.toContain('幾乎可預防所有')
  })
})
