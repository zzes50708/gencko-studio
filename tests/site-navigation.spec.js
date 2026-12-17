import { describe, expect, it } from 'vitest'
import {
  DESKTOP_NAV_GROUPS,
  FOOTER_NAV_GROUPS,
  MOBILE_NAV_ITEMS,
  getNavigationGroup,
  isNavigationLinkActive
} from '../utils/site-navigation'
import { PUBLIC_SITEMAP_ROUTES } from '../utils/site-seo'
import { getBreadcrumbForPath } from '../utils/seo-schemas'

const expectedGroups = [
  ['選購', ['依品系選購 /shop', '線上競標 /auction', '購買與售後 /buying-guide']],
  ['飼養知識', ['新手入門 /start-here', '日常照護 /care', '知識文章 /articles', '常見問題 /faq']],
  ['工具', ['飼養準備度自評 /qs', '個體健康評估 /health', '特寵醫院 /hospital', '基因圖鑑 /genes', '基因計算 /calculator']],
  ['工作室', ['品牌動畫 /', '核心種群 /breeders', '個體證書 /certificates', '設備配置預覽 /merch']]
]
const describeSections = sections => sections.map(({ label, links }) => [
  label, links.map(({ label, to }) => label + ' ' + to)
])

describe('全站導覽', () => {
  it('桌面、手機與頁尾共用核准目的地，每個位置只出現一次', () => {
    expect(describeSections(DESKTOP_NAV_GROUPS)).toEqual(expectedGroups)
    expect(DESKTOP_NAV_GROUPS.every(group => !('to' in group))).toBe(true)
    expect(MOBILE_NAV_ITEMS.map(({ label }) => label)).toEqual(['首頁', '選購', '知識', '工具', '更多'])
    expect(MOBILE_NAV_ITEMS[0].to).toBe('/home')
    expect(describeSections(MOBILE_NAV_ITEMS.flatMap(({ sections }) => sections))).toEqual([
      ...expectedGroups, ['會員', ['我的專區 /profile']]
    ])
    expect(describeSections(FOOTER_NAV_GROUPS)).toEqual([
      ['首頁', ['首頁 /home']], ...expectedGroups, ['會員', ['我的專區 /profile']]
    ])
  })

  it.each([
    ['/', 'brand', '/'],
    ['/hero-lab', 'brand', '/'],
    ['/home', 'home', '/home'],
    ['/shop/all?sp=肥尾守宮', 'explore', '/shop'],
    ['/product/GECKO-1', 'explore', '/shop'],
    ['/compare', 'explore', '/shop'],
    ['/buying-guide#unboxing', 'explore', '/buying-guide'],
    ['/articles/ART-1', 'learn', '/articles'],
    ['/health', 'tools', '/health'],
    ['/qs', 'tools', '/qs'],
    ['/hospital', 'tools', '/hospital'],
    ['/genes/WY', 'tools', '/genes'],
    ['/identity/S-53518', 'brand', '/certificates'],
    ['/merch', 'brand', '/merch'],
    ['/profile', 'profile', '/profile']
  ])('%s 啟用對應群組與唯一連結', (path, group, target) => {
    expect(getNavigationGroup(path)).toBe(group)
    const links = FOOTER_NAV_GROUPS.flatMap(({ links }) => links)
    expect(links.filter(({ to }) => isNavigationLinkActive(path, to)).map(({ to }) => to)).toEqual([target])
  })

  it('不存在的路由不會標示首頁為使用中', () => {
    expect(getNavigationGroup('/stories')).toBeUndefined()
  })
})

describe('B2 sitemap 與 indexing 契約', () => {
  it('納入核准 Hub，排除狀態頁與 placeholder', () => {
    const sitemapPaths = PUBLIC_SITEMAP_ROUTES.map((route) => route.loc)
    expect(sitemapPaths).toEqual(
      expect.arrayContaining(['/home', '/start-here', '/buying-guide', '/certificates'])
    )
    for (const path of ['/hero-lab', '/compare', '/stories', '/profile', '/about', '/why-gencko', '/guide'])
      expect(sitemapPaths).not.toContain(path)
  })

  it('商業首頁優先於 Hero Lab，但兩者都保留公開索引', () => {
    const home = PUBLIC_SITEMAP_ROUTES.find((route) => route.loc === '/home')
    const hero = PUBLIC_SITEMAP_ROUTES.find((route) => route.loc === '/')
    expect(home.priority).toBeGreaterThan(hero.priority)
  })

  it('內容頁 Breadcrumb 回商業首頁，Hero Lab 則維持自己的根路徑', () => {
    expect(getBreadcrumbForPath('/care')[0]).toEqual({ name: '首頁', url: '/home' })
    expect(getBreadcrumbForPath('/')[0]).toEqual({ name: '品牌動畫', url: '/' })
  })
})
