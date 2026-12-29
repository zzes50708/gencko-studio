import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { PURCHASE_RULES } from '../utils/customer-guidance'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const readIfPresent = (path) => {
  try {
    return read(path)
  } catch {
    return ''
  }
}

const backButton = read('../components/TheBackButton.vue')
const appMarquee = read('../components/AppMarquee.vue')
const navbar = read('../components/TheNavbar.vue')
const bottomNav = read('../components/TheBottomNav.vue')
const footer = read('../components/TheFooter.vue')
const hotPicksMarquee = read('../components/home/HotPicksMarquee.vue')
const home = read('../pages/home.vue')
const shopFlipCard = read('../components/ShopFlipCard.vue')
const gradientButton = read('../components/GradientButton.vue')
const interactiveGrid = read('../components/InteractiveGridPattern.vue')
const atroposCard = read('../components/AtroposCard.vue')
const backgroundInteractiveGrid = read('../components/BackgroundInteractiveGrid.vue')
const hotPickTiltCard = read('../components/HomeHotPickTiltCard.vue')
const scenarioTiltCard = read('../components/HomeScenarioTiltCard.vue')
const common = read('../assets/css/style.css')
// 只檢查同一個開頭標籤，避免誤配到其他按鈕的屬性。
function controls(source, name, tag = 'button') {
  const found = [...source.matchAll(/<(button|NuxtLink|a)\b(?:[^>"']|"[^"]*"|'[^']*')*>/g)]
    .filter(
      (m) =>
        m[1] === tag &&
        m[0]
          .match(/\sclass="([^"]+)"/)?.[1]
          .split(/\s+/)
          .includes(name)
    )
    .map((m) => m[0])
  expect(found.length, name).toBeGreaterThan(0)
  if (tag === 'button') for (const el of found) expect(el).toContain('type="button"')
  return found
}
function appControl(source, name, tag) {
  for (const el of controls(source, name, tag))
    expect(el).toMatch(/\sclass="[^"]*\bbtn-app(?:\s|")/)
}
function segments(source, state) {
  expect(source).toContain('class="ui-segments"')
  for (const el of controls(source, 'segment')) expect(el).toContain(':aria-pressed="' + state)
}

const heroLabPage = read('../components/HeroLabPage.vue')
const heroDnaGecko = read('../components/HeroDnaGecko.vue')
const dnaGeckoParticles = read('../components/DnaGeckoParticles.vue')
const nextCta = read('../components/NextCta.vue')
const startHere = read('../pages/start-here.vue')
const nuxtConfig = read('../nuxt.config.ts')
const starterSpecies = read('../components/content/StarterSpeciesComparison.vue')
const care = read('../pages/care.vue')
const faq = read('../pages/faq.vue')
const health = read('../pages/health.vue')
const hospital = read('../pages/hospital.vue')
const auctionIndex = read('../pages/auction/index.vue')
const auctionDetail = read('../pages/auction/[id].vue')
const auctionBidApi = readIfPresent('../server/api/auctions/[id]/bid.post.ts')
const auctionSecurityMigration = readIfPresent(
  '../supabase/migrations/20260903021811_secure_auction_bidding.sql'
)
const breeders = read('../pages/breeders.vue')
const shop = read('../pages/shop/index.vue')
const merchIndex = read('../pages/merch/index.vue')
const merchDetail = read('../pages/merch/[id].vue')
const productDetail = read('../pages/product/[id].vue')
const compare = read('../pages/compare.vue')
const profile = read('../pages/profile.vue')
const identity = read('../pages/identity/[id].vue')
const qs = read('../pages/qs.vue')
const calculator = read('../pages/calculator.vue')
const articlesIndex = read('../pages/articles/index.vue')
const articlesDetail = read('../pages/articles/[id].vue')
const genesIndex = read('../pages/genes/index.vue')
const genesDetail = read('../pages/genes/[id].vue')
const buyingGuide = read('../pages/buying-guide.vue')
const piniaPatch = read('../scripts/patch-pinia.mjs')
const residualLinkSources = [
  read('../pages/articles/[id].vue'),
  read('../pages/articles/index.vue'),
  read('../pages/compare.vue'),
  read('../components/ShopFlipCard.vue'),
  read('../pages/genes/index.vue'),
  read('../pages/profile.vue'),
  read('../pages/qs.vue'),
  read('../pages/merch/index.vue'),
  read('../pages/product/[id].vue'),
  read('../pages/shop/index.vue')
]

describe('Phase 1 共用互動元件 contract', () => {
  it('Pinia hydration 修補同時涵蓋開發與 production bundle', () => {
    expect(piniaPatch).toContain("resolve('node_modules/pinia/dist/pinia.mjs')")
    expect(piniaPatch).toContain("resolve('node_modules/pinia/dist/pinia.prod.cjs')")
    expect(piniaPatch).toContain('Object.prototype.hasOwnProperty.call')
  })

  it('返回按鈕不會在表單情境意外送出', () => {
    expect(backButton).toContain('type="button"')
  })

  it('AppMarquee 在 reduced-motion 下清除 compositor hint', () => {
    expect(appMarquee).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.app-marquee__track\s*\{[\s\S]*?will-change:\s*auto/
    )
  })

  it('共用殼層與熱門卡片關閉 NuxtLink 自動預取，避免初始同時編譯 route payload', () => {
    for (const source of [navbar, bottomNav, footer, hotPicksMarquee, home]) {
      const links = [...source.matchAll(/<NuxtLink\b[\s\S]*?>/g)].map((match) => match[0])
      expect(links.length).toBeGreaterThan(0)
      for (const link of links) expect(link).toContain('no-prefetch')
    }
  })

  it('共用樣式提供鍵盤焦點、44px 操作區、精準游標限定及減少動態', () => {
    expect(nuxtConfig).toContain('~/assets/css/style.css')
    expect(common).toContain('--control-min-height: 44px')
    expect(common).toMatch(/\.btn-app\s*\{[^}]*min-height:\s*var\(--control-min-height\)/)
    expect(common).toMatch(
      /\.ui-segments > button\s*\{[^}]*min-height:\s*var\(--control-min-height\)/
    )
    expect(common).toMatch(/:focus-visible\s*\{\s*outline:\s*var\(--focus-ring\)/)
    expect(common).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*html[^}]+}\s*\*,\s*\*::before,\s*\*::after\s*\{[^}]*animation-duration: 0.01ms !important[^}]*transition-duration: 0.01ms !important/
    )
    expect(common).toMatch(
      /@media \(min-width: 768px\) and \(hover: hover\) and \(pointer: fine\)\s*\{[\s\S]*?@media \(prefers-reduced-motion: no-preference\)[\s\S]*?\.ui-card:is\([^{}]*:hover/
    )
  })

  it('服務首頁熱門精選自動翻頁，允許暫停及手動切換', () => {
    expect(home).toContain('aria-roledescription="輪播"')
    expect(home).toContain('@click="paused = !paused"')
    for (const label of ['上一組個體', '下一組個體'])
      expect(home).toContain('aria-label="' + label + '"')
    expect(home).toMatch(
      /watch\(\[autoPlay, spread\][^{}]*\{\s*if \(!active\) return\s*const timer = setTimeout\(\(\) => flip\(1\), 5000\)\s*cleanup\(\(\) => clearTimeout\(timer\)\)/
    )
    expect(controls(home, 'specimen', 'NuxtLink')[0]).toContain('no-prefetch')
    expect(home).not.toMatch(/hot-stamp-(sold|auction)/)
  })

  it('種群型錄使用直角照片，Footer 配色跟隨日夜主題', () => {
    expect(breeders).toMatch(/\.breeder-photo-card\s*\{[^}]*border-radius:\s*0;/)

    expect(footer).toMatch(/\.site-footer\s*\{[\s\S]*?background:\s*var\(--bg-dark\)/)
    expect(footer).toMatch(/\.site-footer\s*\{[\s\S]*?border-top:\s*1px solid var\(--bd\)/)
    expect(footer).toMatch(
      /@media\s*\(max-width:\s*1100px\)[\s\S]*?\.footer-inner\s*\{[\s\S]*?grid-template-columns:\s*minmax\(0,\s*1fr\)/
    )
    expect(footer).toMatch(
      /@media\s*\(max-width:\s*640px\)[\s\S]*?\.footer-navigation\s*\{[\s\S]*?grid-template-columns:\s*repeat\(2,\s*minmax\(0,\s*1fr\)\)/
    )
  })

  it('GradientButton 在觸控裝置停用高成本旋轉與模糊，保留靜態邊框', () => {
    expect(gradientButton).toContain('@media (hover: none), (pointer: coarse), (max-width: 768px)')
    expect(gradientButton).toMatch(
      /@media\s*\(hover:\s*none\),\s*\(pointer:\s*coarse\),\s*\(max-width:\s*768px\)\s*\{[\s\S]*?\.gb-outer::before\s*\{[\s\S]*?animation:\s*none[\s\S]*?filter:\s*none/
    )
  })

  it('InteractiveGridPattern 不在觸控端註冊滑鼠事件', () => {
    expect(interactiveGrid).toContain(
      "useMediaQuery('(min-width: 768px) and (hover: hover) and (pointer: fine)')"
    )
    expect(interactiveGrid).not.toContain('@mouseenter')
    expect(interactiveGrid).not.toContain('@mouseleave')
    expect(interactiveGrid).toContain('v-on="getHoverEvents(i)"')
  })

  it('AtroposCard 只在 fine pointer 綁定延遲初始化事件並支援 reduced-motion', () => {
    expect(atroposCard).toContain(
      "useMediaQuery('(min-width: 768px) and (hover: hover) and (pointer: fine)')"
    )
    expect(atroposCard).toContain('const hoverEvents = computed(')
    expect(atroposCard).toContain('pointerenter: onEnter')
    expect(atroposCard).toMatch(
      /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.atropos-base\s*\{[\s\S]*?transition:\s*none/
    )
  })

  it('互動背景要求桌機寬度及 fine pointer', () => {
    const desktopFinePointerQuery =
      "useMediaQuery('(min-width: 768px) and (hover: hover) and (pointer: fine)')"
    expect(backgroundInteractiveGrid).toContain(desktopFinePointerQuery)
  })

  it('精選在觸摸、聚焦、離開畫面、減少動態及手動暫停時停止', () => {
    const condition = home.slice(home.indexOf('const autoPlay ='), home.indexOf('const upcoming ='))
    for (const term of [
      'total.value > 1',
      '!reducedMotion.value',
      '!paused.value',
      'inView.value',
      "visibility.value === 'visible'",
      '!focused.value',
      '!(canHover.value && hovering.value)',
      '!touching.value',
      '!isSwiping.value'
    ])
      expect(condition).toContain(term)
    expect(home).toContain('@touchcancel.passive="touching = false"')
    expect(home).not.toMatch(/rotate[XY]\(|will-change:\s*transform/)
  })

  it('最新文章顯示四篇，桌機雙欄及手機單欄', () => {
    expect(controls(home, 'story', 'NuxtLink')[0]).toContain('articlesList.slice(0, 4)')
    expect(home).toMatch(/\.stories\s*\{[^}]*grid-template-columns:\s*1.08fr 1fr/)
    expect(home).toMatch(
      /@media \(max-width: 767px\)[\s\S]*?\.stories,\s*\.handoff\s*\{[^}]*grid-template-columns: minmax\(0, 1fr\)/
    )
  })

  it('未使用的熱門卡片元件仍關閉 NuxtLink 自動預取，Scenario 卡片保留鍵盤 focus', () => {
    expect(hotPickTiltCard).toMatch(/<NuxtLink\s+[^>]*no-prefetch/)
    expect(scenarioTiltCard).toContain(':focus-visible')
  })

  it('Hero Lab 入口不會預取 /home 或 /shop payload', () => {
    for (const source of [heroLabPage]) {
      const links = [...source.matchAll(/<NuxtLink\b[\s\S]*?>/g)].map((match) => match[0])
      expect(links.length).toBeGreaterThan(0)
      for (const link of links) expect(link).toContain('no-prefetch')
    }
  })

  it('內容頁與共用 CTA 不會預取後續 route payload', () => {
    for (const source of [nextCta, startHere, starterSpecies, care, buyingGuide]) {
      const links = [...source.matchAll(/<NuxtLink\b[\s\S]*?>/g)].map((match) => match[0])
      expect(links.length).toBeGreaterThan(0)
      for (const link of links) expect(link).toContain('no-prefetch')
    }
  })

  it('其餘可見內容入口不會預取 route payload', () => {
    for (const source of residualLinkSources) {
      const links = [...source.matchAll(/<NuxtLink\b[\s\S]*?>/g)].map((match) => match[0])
      for (const link of links) expect(link).toContain('no-prefetch')
    }
  })

  it('Health 互動按鈕明確避免送出，觸控端停用 hover 位移並支援 reduced-motion', () => {
    expect(health).toMatch(/<button\s+type="button"\s+class="h-entry-card/)
    for (const name of ['h-q-next-btn', 'h-reset-btn', 'h-submit-btn', 'h-copy-btn']) {
      const button = [...health.matchAll(/<button\b(?:[^"'<>]|"[^"]*"|'[^']*')*>/g)]
        .map(([tag]) => tag)
        .find((tag) => tag.includes('class="' + name + ' '))
      expect(button, name).toContain('type="button"')
    }
    expect(health).toContain('role="progressbar"')
    expect(health).toContain(':aria-valuenow="Math.round(progress)"')
    expect(health).toContain(':aria-pressed="isSelected(q.id, opt.id)"')
    expect(health).toContain('class="h-result" aria-live="polite"')
    expect(health).toMatch(
      /@media \(min-width: 768px\) and \(hover: hover\) and \(pointer: fine\) and \(prefers-reduced-motion: no-preference\)[\s\S]*?\.h-entry-card:hover/
    )
    expect(health).toMatch(/\.h-q-opt\s*\{[^}]*min-height: 60px/)
    expect(health).not.toContain('.h-q-opt:hover')
  })

  it('Hospital 展開列與收藏操作具備鍵盤語意及觸控尺寸', () => {
    expect(hospital).toContain('class="hosp-header-toggle ui-press ui-compact"')
    expect(hospital).toContain(':aria-controls="`hosp-details-${h.id}`"')
    expect(hospital).toContain(':id="`hosp-details-${h.id}`"')
    expect(controls(hospital, 'hosp-header-toggle')[0]).toContain(
      ':aria-expanded="isHospExpanded(h.id)"'
    )
    const favorite = controls(hospital, 'hosp-fav-btn')[0]
    expect(favorite).toContain(':aria-pressed="hospWishlist.includes(h.id)"')
    expect(favorite).toContain(':aria-label=')
    expect(hospital).toMatch(/\.hosp-header-toggle\s*\{[^}]*min-height: 54px/)
    expect(hospital).toMatch(/\.hosp-fav-btn\s*\{[^}]*width: 44px;[^}]*height: 44px/)
    expect(hospital).toMatch(/\.hosp-fav-btn\.active\s*\{[^}]*color: var\(--pri\)/)
    expect(hospital).toMatch(/\.hosp-link\s*\{[^}]*min-height: var\(--control-min-height\)/)
  })

  it('Auction 列表使用可鍵盤操作的 no-prefetch 連結卡片，並限制 hover 動畫於 fine pointer', () => {
    expect(auctionIndex).toMatch(
      /<NuxtLink[\s\S]*?no-prefetch[\s\S]*?:to="`\/auction\/\$\{item\.id\}`"[\s\S]*?class="auction-card(?:\s+[^\"]*)?"/
    )
    expect(auctionIndex).not.toMatch(/class="auction-card(?:\s+[^\"]*)?"\s+@click=/)
    expect(controls(auctionIndex, 'auction-card', 'NuxtLink')[0]).toContain('ui-card')
  })

  it('Auction 列表保留 mobile 掃讀脈絡、倒數語意與鍵盤 focus', () => {
    expect(auctionIndex).toContain('<h1>線上競標</h1>')
    expect(auctionIndex).toContain(':aria-pressed="phase === tab.id"')

    expect(auctionIndex).toMatch(/class="status-badge"[^>]*role="status"/)
    expect(auctionIndex).toMatch(/class="countdown"[^>]*role="timer"/)
    expect(auctionIndex).toContain('aria-label="競標剩餘時間"')
  })

  it('Auction 詳情操作具備明確 button type、44px 控制高度與觸控動畫降級', () => {
    for (const className of [
      'btn-toggle',
      'btn-share',
      'btn-promo',
      'btn-logout',
      'btn-bid',
      'btn-buy-now',
      'btn-login-google',
      'btn-close-promo'
    ]) {
      appControl(auctionDetail, className)
    }
    appControl(auctionDetail, 'btn-login-line')
  })

  it('Auction 詳情圖片與宣傳 Modal 具備可鍵盤操作的 focus contract', () => {
    expect(auctionDetail).toMatch(
      /<button\s+type="button"[\s\S]*?class="main-img"[\s\S]*?aria-label=/
    )
    expect(controls(auctionDetail, 'main-img')[0]).toContain('aria-label=')
    expect(auctionDetail).toMatch(/<dialog\b[^>]*aria-labelledby="promo-dialog-title"/)
    expect(auctionDetail).toContain('@cancel.prevent="closePromo"')
    expect(auctionDetail).toContain(
      "useHistoryModal('auction-promo', () => Boolean(generatedImage.value))"
    )
    expect(auctionDetail).toContain('promoTriggerEl')
  })

  it('Auction 出價改由 server 驗證身份與商業規則，前端不直接寫入資料表', () => {
    expect(auctionDetail).toContain('!isAuctionMember(store.currentUser)')
    expect(auctionDetail).toMatch(
      /await \$fetch\(\s*`\/api\/auctions\/\$\{encodeURIComponent\(auctionId\)\}\/bid`/
    )
    expect(auctionDetail).toContain('getAuctionStatus(currentAuction.value).status !==')
    expect(auctionDetail).toContain('validBidAmount(amount)')
    expect(auctionDetail).not.toMatch(/\.from\('auction_bids'\)\.insert/)
    expect(auctionDetail).not.toMatch(/\.from\('blacklist'\)\.select/)
    expect(auctionDetail).not.toMatch(/\.from\('auctions'\)\s*\.update/)
    expect(auctionBidApi).toContain('serverSupabaseClient')
    expect(auctionBidApi).toContain('supabase.auth.getUser()')
    expect(auctionBidApi).toContain("supabase.rpc('submit_auction_bid'")
  })

  it('Auction migration 啟用公開讀取 RLS，並將出價寫入鎖在 authenticated RPC', () => {
    expect(auctionSecurityMigration).toMatch(
      /alter table public\.auctions enable row level security/i
    )
    expect(auctionSecurityMigration).toMatch(
      /alter table public\.auction_bids enable row level security/i
    )
    expect(auctionSecurityMigration).toMatch(
      /alter table public\.blacklist enable row level security/i
    )
    expect(auctionSecurityMigration).toMatch(/add column if not exists user_id uuid/i)
    expect(auctionSecurityMigration).toMatch(/create schema if not exists private/i)
    expect(auctionSecurityMigration).toMatch(/security definer/i)
    expect(auctionSecurityMigration).toMatch(/set search_path = ''/i)
    expect(auctionSecurityMigration).toMatch(/revoke all on function public\.place_auction_bid/i)
    expect(auctionSecurityMigration).toMatch(
      /grant execute on function public\.place_auction_bid[\s\S]*authenticated/i
    )
  })

  it('Breeders 物種與基因篩選具備共用觸控高度及 reduced-motion', () => {
    segments(breeders, 'breederSp === sp')
    appControl(breeders, 'btn-app--toggle')
    expect(breeders).toContain(':aria-pressed="selectedGene === gene"')
  })

  it('Breeders 物種與基因篩選搭配響應式照片型錄', () => {
    expect(breeders).toContain("v-for=\"sp in ['豹紋守宮', '肥尾守宮']\"")
    expect(breeders).toContain('<h1>核心種群</h1>')

    expect(breeders).not.toContain('<ShopFlipCard')
    expect(breeders).not.toContain('`/product/${i.ID}`')
    expect(breeders).toContain('class="breeder-photo-card"')
    expect(breeders).toContain('class="breeder-caption"')
    for (const cols of [2, 3, 4, 5])
      expect(breeders).toContain('grid-template-columns: repeat(' + cols + ', minmax(0, 1fr))')
  })

  it('Product 詳情照片不再導向證書，操作按鈕明確避免送出', () => {
    expect(productDetail).toMatch(
      /\.from\('site_public_animals'\)[\s\S]*?\.eq\('id', productId\)[\s\S]*?\.maybeSingle\(\)/
    )
    expect(productDetail).toMatch(/const isHydrated = ref\(false\)/)
    expect(productDetail).toContain('v-if="isHydrated && (pending || siteSettingsPending)"')
    expect(productDetail).not.toContain(':to="`/identity/${productModules.identity.id}`"')
    expect(productDetail).not.toContain('點擊圖片可查看專屬電子身分證')
    for (const className of ['btn-share', 'btn-promo', 'btn-close-promo']) {
      expect(productDetail).toMatch(
        new RegExp(`<button[\\s\\S]*?type="button"[\\s\\S]*?class="[^"\\n]*${className}`)
      )
    }
    // 實際觸控尺寸與版面由 product-mobile-layout E2E 驗證。
  })

  it('Product 詳情保留收藏操作與鍵盤 focus', () => {
    expect(productDetail).toContain('const isWishlisted = computed(')
    expect(productDetail).toMatch(
      /<button[\s\S]*?type="button"[\s\S]*?class="[^"\n]*\bbtn-wishlist\b[^"\n]*"[\s\S]*?:aria-pressed="isWishlisted"/
    )
    appControl(productDetail, 'btn-wishlist')
  })

  it('Product 宣傳圖卡 Modal 具備 dialog 語意與 focus 還原', () => {
    expect(productDetail).toMatch(/<dialog\b[^>]*aria-labelledby="promo-dialog-title"/)
    expect(productDetail).toContain('@cancel.prevent="closePromo"')
    expect(productDetail).toContain('promoTriggerEl')
  })

  it('Compare 移除/清空與 action 連結具備語意、44px 尺寸及觸控動效降級', () => {
    expect(compare).toMatch(/<button[\s\S]*?type="button"[\s\S]*?class="[^"\n]*clear-all-btn/)
    expect(compare).toMatch(
      /<button[\s\S]*?type="button"[\s\S]*?class="[^"\n]*\bremove-btn\b[^"\n]*"[\s\S]*?aria-label=/
    )
    appControl(compare, 'clear-all-btn')
    appControl(compare, 'remove-btn')
    appControl(compare, 'btn-action', 'NuxtLink')
  })

  it('Identity PDF 操作保留原生按鈕、觸控尺寸與焦點', () => {
    expect(identity).toMatch(
      /<button[\s\S]*?type="button"[\s\S]*?class="act-btn btn-app btn-app--secondary"[\s\S]*?aria-label="儲存個體證書為 PDF"/
    )
    appControl(identity, 'act-btn')

    expect(identity).toContain('window.print()')
  })

  it('Articles 列表篩選使用原生 button、狀態屬性與共用觸控尺寸', () => {
    expect(articlesIndex).not.toContain('role="button"')
    for (const [name, state] of [
      ['nav-chip', 'artCat === cat.value'],
      ['q-tag', 'searchQuery === t']
    ]) {
      appControl(articlesIndex, name)
      expect(controls(articlesIndex, name)[0]).toContain(':aria-pressed="' + state + '"')
    }
    expect(articlesIndex).toMatch(
      /const categoryOptions = computed\([\s\S]*?new Set\([\s\S]*?article\.Category[\s\S]*?options\.push/
    )
    expect(articlesIndex).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))')
  })

  it('Genes 列表分段具備狀態，基因卡片連結編碼並限制 hover', () => {
    segments(genesIndex, 'geneSpecies === ')
    expect(controls(genesIndex, 'gene-btn-item', 'NuxtLink')[0]).toContain('ui-card')
    expect(genesIndex).toContain(':to="`/genes/${encodeURIComponent(g)}`"')
    expect(genesIndex).toMatch(
      /@media \(min-width: 768px\) and \(hover: hover\) and \(pointer: fine\)\s*\{[^{}]*\.gene-btn-item:hover/
    )
  })

  it('Gene 詳情缺資料不觸發 406，loading 分支具備 hydration gate', () => {
    expect(genesDetail).toMatch(
      /\.from\('site_public_genetic_pages'\)[\s\S]*?\.eq\('name', name\)[\s\S]*?\.maybeSingle\(\)/
    )
    expect(genesDetail).toMatch(/useLazyAsyncData\(\s*\(\) => `gene-\$\{geneName\.value\}`/)
    expect(genesDetail).toContain('geneData.value?.Name === geneName.value')
    expect(genesDetail).toMatch(/const isHydrated = ref\(false\)/)
    expect(genesDetail).toContain('v-if="isHydrated && pending"')
    expect(genesDetail).toContain('class="loader"')

    expect(genesDetail).not.toContain('查完詞條，接著模擬配對')
    expect(genesDetail).toContain('<span class="warn-text">{{ geneWarningText }}</span>')
    expect(genesDetail).toMatch(/\.folio\s*\{[^}]*overflow-wrap: anywhere/)
    expect(genesDetail).toMatch(/\.warn-text\s*\{[^}]*white-space: pre-line/)
  })

  it('新手三步使用共用按鈕連往評估、照護及醫院', () => {
    expect(startHere).toContain('aria-label="飼養準備三步"')
    expect(startHere).toContain('<ContentPreparationChecklist />')
    expect(startHere + starterSpecies).not.toMatch(/<details|<summary|href="#|:href="`#/)
    for (const to of ['/qs', '/care', '/health', '/hospital'])
      expect(
        controls(startHere, 'btn-app', 'NuxtLink').some((el) => el.includes('to="' + to + '"'))
      ).toBe(true)
  })

  it('舊物種頁固定轉到比較錨點，照護決策入口以品牌按鈕連回新手入門', () => {
    expect(nuxtConfig).toContain(
      "'/guide': { redirect: { to: STARTER_SPECIES_PATH, statusCode: 301 } }"
    )
    expect(nuxtConfig).toContain(
      "'/why-gencko': { redirect: { to: '/buying-guide', statusCode: 301 } }"
    )
    for (const page of ['guide', 'why-gencko', 'stories', 'about']) {
      expect(readIfPresent(`../pages/${page}.vue`)).toBe('')
    }
    const shortcuts = care.match(/<nav\b[^>]*data-testid="care-decision-map"[\s\S]*?<\/nav>/)?.[0]
    expect(shortcuts).toBeTruthy()
    const [entry] = controls(shortcuts, 'btn-app', 'NuxtLink')
    expect(entry).toContain("['/start-here', '新手入門']")
    expect(entry).toContain(':to="url"')
    expect(entry).toContain("url === '/start-here' ? 'btn-app--primary' : 'btn-app--text'")
  })

  it('內容直接呈現，保留原有文章章節列與 FAQ 問答操作', () => {
    for (const page of [buyingGuide, care, qs, genesDetail, articlesDetail]) {
      expect(page).not.toMatch(/<details\b|<summary\b/)
    }
    const policy = read('../components/content/PurchasePolicy.vue')
    expect(buyingGuide).toContain('<ContentPurchasePolicy')
    expect(policy).toContain('v-for="rule in PURCHASE_RULES" :id="rule.id"')
    const targets = [...buyingGuide.matchAll(/href="#([^"]+)"/g)].map((m) => m[1])
    expect(new Set(targets)).toEqual(new Set(['reservation', 'delivery', 'unboxing']))
    for (const id of targets)
      expect(PURCHASE_RULES.filter((rule) => rule.id === id)).toHaveLength(1)

    expect(articlesDetail).toContain('aria-label="文章章節"')
    expect(articlesDetail).not.toContain('reader-chapter-shortcuts')
    expect(faq).toContain('aria-expanded')
  })

  it('Care 所有按鈕明確避免送出，主要錨點與文章控制具備 44px 及動效降級', () => {
    const buttons = [...care.matchAll(/<button\b[\s\S]*?>/g)].map((match) => match[0])
    expect(buttons.length).toBeGreaterThan(0)
    for (const button of buttons) expect(button).toContain('type="button"')
    const group = care.match(/<div\s+class="ui-segments"[\s\S]*?<\/div>/)?.[0]
    expect(group).toContain('role="group"')
    expect(group).toContain(`:aria-label="'飼養箱' + row.label"`)
    for (const key of ['mode', 'size', 'floor']) expect(care).toContain(`key: '${key}'`)
    const options = [...group.matchAll(/<button\b[\s\S]*?>/g)]
    expect(options.length).toBeGreaterThan(0)
    for (const [option] of options) {
      expect(option).toContain('v-for="(label, key) in row.options"')
      expect(option).toContain(':aria-pressed="habitat[row.key] === key"')
      expect(option).toContain('@click="configure(row.key, key)"')
    }
    expect(care).toMatch(/\.config-row \.ui-segments\s*\{[^}]*--control-min-height: 44px/)
    expect(care).toContain('@media (prefers-reduced-motion: no-preference)')
    appControl(care, 'care-chip')
    expect(care).not.toContain('showSpeciesCompare')
    expect(care).not.toContain('class="care-faq-list"')
  })

  it('QS 問卷與結果控制明確避免送出，具備 44px、focus、fine-pointer hover 與 reduced-motion', () => {
    const buttons = [...qs.matchAll(/<button\b[\s\S]*?>/g)].map((match) => match[0])
    expect(buttons.length).toBeGreaterThan(0)
    for (const button of buttons) expect(button).toContain('type="button"')
    appControl(qs, 'qs-nav-btn')
    appControl(qs, 'qs-reset-btn')
    expect(qs).toMatch(/\.qs-option-btn\s*\{[^}]*min-height: 64px/)

    expect(qs).toMatch(/<button[^>]+class="btn-app btn-app--text"[^>]*>\s*修改這題/)
    expect(qs).toMatch(
      /<NuxtLink[^>]+class="btn-app btn-app--primary"[^>]*>\s*\{\{ nextAction.text/
    )
    expect(qs).toContain(':aria-pressed="selectedOptionId === opt.id"')
    expect(qs).toMatch(
      /@media \(min-width: 768px\) and \(hover: hover\) and \(pointer: fine\)\s*\{[^{}]*\.qs-option-btn:hover/
    )
  })

  it('購買流程與 Hero Lab 入口具備鍵盤 focus、觸控尺寸與動效降級', () => {
    expect(buyingGuide).toContain('aria-label="購買流程步驟"')
    expect(buyingGuide).toContain('aria-label="收件提醒"')
    expect(buyingGuide).not.toContain('<NextCta')
    expect(heroLabPage).toMatch(/class="hero-lab-home-link[^"]*"/)
    expect(heroLabPage).toMatch(
      /\.hero-lab-home-link\s*\{[\s\S]*?min-height:\s*var\(--control-min-height\)/
    )
    expect(heroLabPage).toContain('.hero-lab-home-link:focus-visible')
  })

  it('Hero Lab 保留 SSR 首頁出口，並依 WebGL 2 能力啟動 3D', () => {
    expect(heroLabPage).toContain("getContext('webgl2')")
    expect(heroLabPage).toContain("matchMedia('(prefers-reduced-motion: reduce)')")
    expect(heroLabPage).toMatch(/<NuxtLink\s+no-prefetch\s+to="\/home"/)
    expect(heroLabPage).toContain('<noscript class="hero-lab-status">')
    expect(heroLabPage).toContain('window.setTimeout(showHeroUnavailable, 30000)')
    expect(heroLabPage).toMatch(/<HeroDnaGecko\s+v-if="hero3dEnabled"/)
    expect(heroDnaGecko).toContain('@webglcontextlost.capture="emit(\'scene-unavailable\')"')
    expect(heroDnaGecko).toMatch(
      /<div class="hero-canvas-shell">[\s\S]*?<LazyTresCanvas[\s\S]*?<\/LazyTresCanvas>/
    )
    expect(heroDnaGecko).not.toContain('hero-mobile-fallback')
    expect(heroDnaGecko).toContain('<LazyHeroLogoDisc src="/hero-logo.webp" flip />')
    expect(heroDnaGecko).toContain('v-if="sceneReady && !selectedCard"')
    expect(heroLabPage).not.toContain('hero-lab-scroll-space--static-mobile')
    expect(heroLabPage).toContain('v-if="hero3dEnabled" class="hero-lab-scroll-space"')
    expect(heroLabPage).toMatch(/\.hero-lab-scroll-space\s*\{[\s\S]*?height:\s*1500dvh[\s\S]*?\}/)
    expect(heroLabPage).toMatch(
      /@media\s*\(max-width:\s*767px\),\s*\(hover:\s*none\),\s*\(pointer:\s*coarse\)[\s\S]*?\.hero-lab-scroll-space\s*\{[\s\S]*?height:\s*1100svh/
    )
  })

  it('Hero Lab base environment 停用額外 scene blur', () => {
    expect(dnaGeckoParticles).toMatch(
      /envRT\s*=\s*pmrem\.fromScene\(new RoomEnvironment\(\),\s*0\)/
    )
  })

  it('Hero Lab 重用單一 PMREM prefilter，避免重複編譯內建 GGX shader', () => {
    expect(dnaGeckoParticles.match(/pmrem\.fromScene\(/g) ?? []).toHaveLength(1)
    expect(dnaGeckoParticles).toMatch(/eggShardMat\.envMap\s*=\s*envRT\.texture/)
  })
})
