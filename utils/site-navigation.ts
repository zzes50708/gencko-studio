export type NavigationGroupKey = 'home' | 'explore' | 'learn' | 'tools' | 'brand' | 'profile'

export interface NavigationLink {
  label: string
  to: string
}

export interface NavigationSection {
  label: string
  links: NavigationLink[]
}

interface NavigationGroup extends NavigationSection {
  key: Exclude<NavigationGroupKey, 'home' | 'profile'>
}

export const HOME_NAV_LINK = { label: '首頁', to: '/home' }
export const PROFILE_NAV_LINK = { label: '我的專區', to: '/profile' }

const explore = {
  key: 'explore',
  label: '選購',
  links: [
    { label: '依品系選購', to: '/shop' },
    { label: '線上競標', to: '/auction' },
    { label: '購買與售後', to: '/buying-guide' }
  ]
} satisfies NavigationGroup

const learn = {
  key: 'learn',
  label: '飼養知識',
  links: [
    { label: '新手入門', to: '/start-here' },
    { label: '日常照護', to: '/care' },
    { label: '知識文章', to: '/articles' },
    { label: '常見問題', to: '/faq' }
  ]
} satisfies NavigationGroup

const tools = {
  key: 'tools',
  label: '工具',
  links: [
    { label: '飼養準備度自評', to: '/qs' },
    { label: '個體健康評估', to: '/health' },
    { label: '特寵醫院', to: '/hospital' },
    { label: '基因圖鑑', to: '/genes' },
    { label: '基因計算', to: '/calculator' }
  ]
} satisfies NavigationGroup

const brand = {
  key: 'brand',
  label: '工作室',
  links: [
    { label: '品牌動畫', to: '/' },
    { label: '關於工作室', to: '/about' },
    { label: '核心種群', to: '/breeders' },
    { label: '個體證書', to: '/certificates' },
    { label: '設備配置預覽', to: '/merch' }
  ]
} satisfies NavigationGroup

const member = { label: '會員', links: [PROFILE_NAV_LINK] }

export const DESKTOP_NAV_GROUPS = [explore, learn, tools, brand]

export const MOBILE_NAV_ITEMS = [
  { key: 'home', ...HOME_NAV_LINK, sections: [] },
  { key: 'explore', label: '選購', sections: [explore] },
  { key: 'learn', label: '知識', sections: [learn] },
  { key: 'tools', label: '工具', sections: [tools] },
  { key: 'more', label: '更多', sections: [brand, member] }
] as const

export const FOOTER_NAV_GROUPS = [
  { label: '首頁', links: [HOME_NAV_LINK] },
  ...DESKTOP_NAV_GROUPS,
  member
] satisfies NavigationSection[]

export const SITE_NAV_LABELS: Record<string, string> = Object.fromEntries(
  FOOTER_NAV_GROUPS.flatMap(({ links }) => links.map(({ to, label }) => [to, label]))
)

const getRouteRoot = (path: string) => '/' + (path.split(/[/?#]/)[1] || '')
const sectionRoots: Record<string, string> = {
  '/hero-lab': '/',
  '/product': '/shop',
  '/compare': '/shop',
  '/identity': '/certificates',
  '/line-login-return': '/profile'
}

const getNavigationRoot = (path: string): string => {
  const root = getRouteRoot(path)
  return sectionRoots[root] ?? root
}

export const isNavigationLinkActive = (path: string, to: string): boolean =>
  getNavigationRoot(path) === to

export const getNavigationGroup = (path: string): NavigationGroupKey | undefined => {
  const root = getNavigationRoot(path)
  if (root === HOME_NAV_LINK.to) return 'home'
  if (root === PROFILE_NAV_LINK.to) return 'profile'
  return DESKTOP_NAV_GROUPS.find(({ links }) => links.some(({ to }) => to === root))?.key
}
