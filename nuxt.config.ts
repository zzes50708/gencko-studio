// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve } from 'node:path'
import {
  SITE_URL,
  SITE_NAME,
  SITE_DESCRIPTION,
  SOCIAL_SAME_AS,
  BRAND_LOGO_URL,
  WEBSITE_AT_ID,
  ORG_AT_ID,
  STARTER_SPECIES_PATH
} from './utils/site-constants'
import { serializeJsonLd } from './utils/structured-data'
import { tresProductionDevtools } from './utils/tres-production-devtools.mjs'
import { threeRendererLifetime } from './utils/three-renderer-lifetime.mjs'
const crawlRestrictions = [
  '/api/auth/',
  '/api/auctions/',
  '/api/cron/',
  '/api/telemetry',
  '/api/hospital-place-search',
  '/auction-management',
  '/shop/curate'
]
const privatePage = {
  headers: { 'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'private, no-store' }
}
const offlineRevision = createHash('sha256')
  .update(readFileSync(fileURLToPath(new URL('./public/offline.html', import.meta.url))))
  .digest('hex')
const localUtilsDir = fileURLToPath(new URL('./utils/', import.meta.url)).replaceAll('\\', '/')
const projectDir = fileURLToPath(new URL('.', import.meta.url))
// Keep local build and review trees outside this project's file watchers.
const localTrees = ['.scratch', '.npm-cache', '.nuxt-*-check', '.output']
const localWatchPaths = localTrees.map((dir) => resolve(projectDir, dir).replaceAll('\\', '/'))
const buildDir = process.env.GENCKO_BUILD_DIR || '.nuxt'
const gaId = process.env.NUXT_PUBLIC_GA_ID || 'G-93T0C2KMEZ'
const enableGa =
  (process.env.NODE_ENV === 'production' && process.env.VERCEL_ENV !== 'preview') ||
  process.env.NUXT_PUBLIC_ENABLE_GA === 'true'

export default defineNuxtConfig({
  // Keep the existing application structure during the Nuxt 4 security upgrade.
  srcDir: '.',
  dir: { app: 'app' },
  // Optional isolated output for local verification while an editor/dev session exists.
  buildDir,
  compatibilityDate: '2024-04-16',
  devtools: { enabled: true },
  hooks: {
    'pages:extend'(pages) {
      if (process.env.NODE_ENV === 'development') return
      for (let i = pages.length - 1; i >= 0; i--) {
        if (['/hero-lab', '/hero-lab-preview'].includes(pages[i]!.path)) pages.splice(i, 1)
      }
    },
    'build:manifest'(manifest) {
      // 只移除預取提示。首頁檢查 WebGL 和動態偏好後仍立即載入完整場景。
      const deferred = new Set([
        'components/hero-preview/PreviewCanvas.vue',
        'components/care/HabitatViewport.client.vue',
        'components/cabinet/CabinetWorkspace.vue'
      ])
      for (const chunk of Object.values(manifest)) {
        if (chunk.dynamicImports)
          chunk.dynamicImports = chunk.dynamicImports.filter((id) => !deferred.has(id))
      }
    }
  },
  // 測試截圖、追蹤與獨立建置不是網站原始碼，避免寫入時觸發整頁重載。
  ignore: ['output/**', 'test-results/**', ...localTrees.flatMap((dir) => [dir, dir + '/**'])],

  // 注意：不要在這裡用 routeRules 對 `/` 做 redirect，
  // 會影響 Nuxt 內部導覽。

  // 修正 dev 時 Vite 無法解析 `#app-manifest`（Nuxt app manifest 虛擬模組）
  experimental: {
    appManifest: true,
    defaults: { useAsyncData: { deep: true } }
  },

  // 修正 dev 模式 Vite 無法解析 `#app-manifest`（避免全站掉樣式/只剩文字）
  // 開發時先整理兩套場景的相依，避免首次切換預覽時 Vite 重建快取、中斷非同步元件。
  $development: {
    vite: {
      optimizeDeps: {
        include: [
          '@vue/devtools-core',
          'web-vitals',
          'three',
          'three/addons/geometries/RoundedBoxGeometry.js',
          'three/addons/loaders/GLTFLoader.js',
          'three/addons/objects/Reflector.js',
          'three/addons/postprocessing/EffectComposer.js',
          'three/addons/postprocessing/OutputPass.js',
          'three/addons/postprocessing/RenderPass.js',
          'three/addons/postprocessing/ShaderPass.js',
          'three/addons/postprocessing/UnrealBloomPass.js',
          'three/addons/utils/BufferGeometryUtils.js',
          '@tresjs/post-processing',
          'three/examples/jsm/environments/RoomEnvironment.js',
          'three/examples/jsm/geometries/ConvexGeometry.js',
          'three/examples/jsm/geometries/TextGeometry.js',
          'three/examples/jsm/lines/LineMaterial.js',
          'three/examples/jsm/lines/LineSegments2.js',
          'three/examples/jsm/lines/LineSegmentsGeometry.js',
          'three/examples/jsm/loaders/FontLoader.js',
          'three/examples/jsm/loaders/GLTFLoader.js'
        ]
      }
    }
  },
  vite: {
    // Separate the dependency cache for each isolated dev/build session.
    cacheDir: resolve(projectDir, buildDir, 'vite-cache'),
    plugins: [tresProductionDevtools(), threeRendererLifetime()],
    build: {
      rollupOptions: { maxParallelFileOps: process.platform === 'win32' ? 1 : undefined }
    },
    // 開發模式的同一 CSS 網址會依 Accept 回傳樣式或 JS 模組，快取必須分開。
    server: {
      headers: { Vary: 'Origin, Accept' },
      watch: { ignored: ['**/output/**', '**/test-results/**', ...localWatchPaths] }
    },
    resolve: {
      alias: {
        '#app-manifest': fileURLToPath(new URL('./app-manifest.stub.mjs', import.meta.url))
      }
    }
  },

  // 註冊所需模組
  modules: [
    '@nuxtjs/supabase',
    '@pinia/nuxt',
    '@vueuse/nuxt',
    '@nuxtjs/sitemap',
    '@nuxtjs/robots',
    '@nuxt/image',
    '@vite-pwa/nuxt',
    // 保留既有版型的元件名稱，對應新版 @vite-pwa/nuxt 的安裝清單元件。
    function registerPwaManifestAlias(_options, nuxt) {
      nuxt.hook('components:extend', (components) => {
        const manifest = components.find((component) => component.pascalName === 'NuxtPwaManifest')
        if (
          manifest &&
          !components.some((component) => component.pascalName === 'VitePwaManifest')
        ) {
          components.push({
            ...manifest,
            pascalName: 'VitePwaManifest',
            kebabName: 'vite-pwa-manifest'
          })
        }
      })
    },
    '@tresjs/nuxt'
  ],

  // 🌟 Nuxt Image 設定
  image: {
    provider: 'ipx',
    domains: [
      'cdn.jsdelivr.net',
      'drive.google.com',
      'wsrv.nl' // 🌟 必須加入白名單，讓 Vercel 允許讀取被壓縮後的圖片
    ],
    screens: {
      xs: 320,
      sm: 640,
      md: 768,
      lg: 1024,
      xl: 1280,
      xxl: 1536
    },
    format: ['webp']
  },

  // 🌟 PWA 模組設定
  pwa: {
    // 'autoUpdate'：新版本上線時 Service Worker 自動背景更新，不再顯示「立即更新」提示
    registerType: 'autoUpdate',
    additionalManifestEntries: [{ url: '/offline.html', revision: offlineRevision }],
    manifest: {
      id: '/',
      start_url: '/',
      scope: '/',
      name: 'Gencko Studio',
      short_name: 'Gencko',
      description: 'Gencko Studio 提供守宮選購、基因計算機與特寵醫院查詢。',
      theme_color: '#e6e3e3',
      background_color: '#e6e3e3',
      display: 'standalone',
      orientation: 'portrait',
      categories: ['shopping', 'lifestyle'],
      shortcuts: [
        {
          name: '選購守宮',
          short_name: '選購',
          url: '/shop',
          icons: [
            {
              src: '/pwa/icon-192.png',
              sizes: '192x192'
            }
          ]
        },
        {
          name: '線上競標',
          short_name: '競標',
          url: '/auction',
          icons: [
            {
              src: '/pwa/icon-192.png',
              sizes: '192x192'
            }
          ]
        },
        {
          name: '基因計算機',
          short_name: '計算機',
          url: '/calculator',
          icons: [
            {
              src: '/pwa/icon-192.png',
              sizes: '192x192'
            }
          ]
        }
      ],
      icons: [
        {
          src: '/pwa/icon-192.png',
          sizes: '192x192',
          type: 'image/png'
        },
        {
          src: '/pwa/icon-512.png',
          sizes: '512x512',
          type: 'image/png'
        },
        {
          src: '/pwa/maskable-512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable'
        }
      ]
    },
    generateSW: {
      // 離線頁由 additionalManifestEntries 加入。頁面模組仍按需快取。
      globPatterns: ['pwa/icon-192.png', 'pwa/nav-logo.webp', 'theme-init.js'],
      // 自訂轉換保留 /offline.html 原址，避免預設轉換移除副檔名使安裝失敗。
      manifestTransforms: [
        (entries) => ({
          manifest: entries.filter(({ url }) =>
            /^(?:pwa\/(?:icon-192\.png|nav-logo\.webp)|theme-init\.js|offline\.html|manifest\.webmanifest)$/.test(
              url.replace(/^\//, '')
            )
          )
        })
      ],
      // 線上導航直接取得正式頁面，只有網路失敗才使用已快取的離線頁。
      navigateFallback: null,
      cleanupOutdatedCaches: true,
      runtimeCaching: [
        {
          urlPattern: ({ request, sameOrigin, url }) =>
            sameOrigin && request.mode === 'navigate' && !url.pathname.startsWith('/api/'),
          handler: 'NetworkOnly',
          options: { precacheFallback: { fallbackURL: '/offline.html' } }
        },
        {
          urlPattern: ({ sameOrigin, url }) =>
            sameOrigin && url.pathname.startsWith('/_nuxt/') && url.pathname.endsWith('.js'),
          handler: 'CacheFirst',
          options: {
            cacheName: 'nuxt-modules-cache',
            expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 30 },
            cacheableResponse: { statuses: [200] }
          }
        },
        {
          // 競標不可用舊快取冒充最新價格或狀態，必須先於一般資料快取比對。
          urlPattern:
            /^https:\/\/sfndneptcwhblvrxykcy\.supabase\.co\/rest\/v1\/(?:auctions|auction_bids)(?:[/?]|$)/i,
          handler: 'NetworkOnly'
        },
        {
          urlPattern: /^https:\/\/cdn\.jsdelivr\.net\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'cdn-images-cache',
            expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            cacheableResponse: { statuses: [0, 200] }
          }
        },
        {
          // 🌟 新增：快取 wsrv.nl 圖片代理回應（所有圖片的最終出口）
          urlPattern: /^https:\/\/wsrv\.nl\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'wsrv-images-cache',
            expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 },
            cacheableResponse: { statuses: [0, 200] }
          }
        },
        {
          // 🌟 新增：快取 GitHub Raw（getCleanUrl 將 jsDelivr 轉換後的實際來源）
          urlPattern: /^https:\/\/raw\.githubusercontent\.com\/.*/i,
          handler: 'CacheFirst',
          options: {
            cacheName: 'github-raw-cache',
            expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
            cacheableResponse: { statuses: [0, 200] }
          }
        },
        {
          // 售價、售出狀態及下架內容不使用舊 API 快取冒充最新資料。
          urlPattern: /^https:\/\/sfndneptcwhblvrxykcy\.supabase\.co\/rest\/v1\/.*/i,
          handler: 'NetworkOnly'
        }
      ]
    },
    devOptions: {
      // 開發模式不啟用 dev service worker，避免缺少 `.nuxt/dev-sw-dist/sw.js` 時造成 Vite PWA 外掛報錯
      enabled: false,
      type: 'module'
    }
  },

  ssr: true,
  site: {
    url: SITE_URL,
    name: 'Gencko Studio'
  },

  sitemap: {
    sources: ['/api/_sitemap-urls'],
    exclude: [
      '/calc',
      '/prototypes/**',
      '/hero-lab-preview',
      '/guide',
      '/why-gencko',
      /^\/merch\/.+/,
      '/stories',
      '/shop/curate',
      '/hero-lab',
      '/compare',
      '/profile',
      '/profile-care',
      '/shop/finder',
      '/auction-management',
      '/line-login-return',
      '/identity/**'
    ]
  },

  robots: {
    // 由路由設定私人頁標頭，避免模組以通用 index 覆蓋 noindex。
    header: false,
    sitemap: `${SITE_URL}/sitemap.xml`,
    groups: [
      {
        userAgent: ['*'],
        allow: ['/'],
        disallow: crawlRestrictions
      },
      {
        userAgent: [
          'OAI-SearchBot',
          'ChatGPT-User',
          'PerplexityBot',
          'Perplexity-User',
          'Claude-SearchBot',
          'Claude-User',
          'ClaudeBot',
          'Google-Extended'
        ],
        allow: ['/'],
        disallow: crawlRestrictions
      },
      // 其他原本拒絕的訓練爬蟲保持原設定。
      {
        userAgent: [
          'GPTBot',
          'Applebot-Extended',
          'CCBot',
          'anthropic-ai',
          'cohere-ai',
          'Bytespider'
        ],
        disallow: ['/']
      }
    ]
  },

  // 暴露 GA 設定給 plugins/ga-deferred.client.ts 使用
  runtimeConfig: {
    // Vercel Cron 與 Supabase Edge Function 之間的私密設定，不會送到瀏覽器。
    cronSecret: process.env.CRON_SECRET,
    hospitalSyncSecret: process.env.HOSPITAL_SYNC_SECRET,
    supabaseUrl: process.env.SUPABASE_URL,
    public: {
      gaId,
      enableGa
    }
  },

  // #17 靜態預渲染穩定頁面：build time 產生 HTML，TTFB 從 ~600ms 降到 < 50ms
  // 只選內容變動極少的頁（utils/ 內 hardcoded data 為主）
  // 若日後改成動態內容需從這移除以避免 stale
  nitro: {
    compressPublicAssets: true,
    rollupConfig: {
      maxParallelFileOps: process.platform === 'win32' ? 1 : undefined,
      plugins: [
        {
          name: 'nuxt-windows-prerender-driver',
          resolveId(id: string) {
            // Windows 的 Nuxt 使用 file URL，轉為 Rollup 可封裝的本機路徑。
            if (
              id.startsWith('file:') &&
              id.endsWith('/nitro-server/dist/runtime/utils/cache-driver.mjs')
            )
              return fileURLToPath(id).replaceAll('\\', '/')
          }
        }
      ]
    },
    // 將 HTML 清理套件及解析器一併打包，避免正式環境以 CommonJS 載入 ESM 而回傳 500。
    // Keep Nuxt's Unhead/Hookable versions together instead of flattening v2/v3 dependencies.
    externals: {
      // Keep project utilities in the Nitro bundle. On Windows, externalizing them can
      // produce relative imports that resolve outside the project in the dev server.
      inline: [
        (id: string) => id.replaceAll('\\', '/').startsWith(localUtilsDir),
        'sanitize-html',
        'htmlparser2',
        'unhead',
        '@unhead/vue',
        'hookable'
      ]
    },
    prerender: {
      concurrency: process.platform === 'win32' ? 1 : undefined,
      // FAQ 依 question、category 與 q 輸出實際內容，不能共用同一份靜態 HTML。
      routes: ['/qs', '/compare', '/calculator']
    }
  },

  // #23 全站 CSP（含必要的第三方白名單：GTM / GA / Cloudflare Insights / LINE LIFF /
  // Supabase / wsrv.nl 圖床 / GitHub Raw / jsDelivr）。
  // 保留必要內嵌相容性並禁止 eval；較嚴格內嵌政策先以 Report-Only 驗證。
  routeRules: {
    '/api/**': { headers: { 'X-Robots-Tag': 'noindex' } },
    '/auction-management': privatePage,
    '/profile': privatePage,
    '/profile-care': privatePage,
    '/compare': { headers: { 'X-Robots-Tag': 'noindex, follow' } },
    '/identity/**': privatePage,
    '/hero-lab': privatePage,
    '/hero-lab-preview': privatePage,
    '/prototypes/**': privatePage,
    '/guide': { redirect: { to: STARTER_SPECIES_PATH, statusCode: 301 } },
    '/why-gencko': { redirect: { to: '/buying-guide', statusCode: 301 } },
    '/shop/curate': {
      headers: {
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    },
    '/line-login-return': {
      headers: {
        'Cache-Control': 'private, no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow'
      }
    },
    '/**': {
      headers: {
        'Content-Security-Policy': [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://www.google-analytics.com https://static.cloudflareinsights.com https://static.line-scdn.net",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: blob: https:",
          "media-src 'self' https:",
          "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.google-analytics.com https://*.analytics.google.com https://*.g.doubleclick.net https://api.line.me https://wsrv.nl https://tiles.openfreemap.org",
          "worker-src 'self' blob:",
          "frame-src 'self' https://access.line.me https://maps.google.com https://www.google.com",
          "frame-ancestors 'self'",
          "object-src 'none'",
          "base-uri 'self'",
          "form-action 'self' https://access.line.me"
        ].join('; '),
        // 先觀察內嵌腳本相容性，再收緊第二階段政策。
        'Content-Security-Policy-Report-Only':
          "script-src 'self' https://www.googletagmanager.com https://www.google-analytics.com https://static.cloudflareinsights.com https://static.line-scdn.net; object-src 'none'; base-uri 'self'",
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin'
      }
    }
  },

  // url / key 由 @nuxtjs/supabase 從 env 自動讀（SUPABASE_URL / SUPABASE_KEY）
  // 本機：.env；Vercel：Project Settings → Environment Variables
  supabase: {
    redirect: false
  },

  css: [
    '~/assets/css/style.css',
    '~/assets/css/page-headings.css',
    '~/assets/css/reading.css',
    '~/assets/css/site-experience.css',
    '~/assets/css/spatial.css',
    '~/assets/css/editorial.css'
  ],

  // 🌟 全站應用程式設定
  app: {
    pageTransition: false,
    head: {
      titleTemplate: '%s | Gencko Studio',
      title: 'Gencko 專業守宮選育｜特殊基因品系 × 新手飼養教學一站式服務',
      htmlAttrs: { lang: 'zh-TW' },
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1.0, viewport-fit=cover' },
        {
          name: 'google-site-verification',
          content: '_RPwv-IS560bfhmF6F7-XKJ4I4p5ZxMD6ELO-lN8Cns'
        },
        {
          name: 'description',
          content: SITE_DESCRIPTION
        },
        {
          name: 'keywords',
          content:
            '豹紋守宮,守宮,基因計算機,守宮品系,守宮飼養,新手飼養,Eublepharis macularius,Gencko,守宮繁育,守宮選購,特寵醫院'
        },
        { property: 'og:type', content: 'website' },
        { property: 'og:site_name', content: 'Gencko Studio' },
        // 全站預設社群分享卡：wsrv.nl 即時合成 1200×630（淺灰 #E6E3E3 底 + 中央 logo）
        {
          property: 'og:image',
          content:
            'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85'
        },
        // 各頁可覆寫不同尺寸或格式的圖片，避免全站硬套預設分享卡的規格。
        { property: 'og:locale', content: 'zh_TW' },
        { name: 'twitter:card', content: 'summary_large_image' },
        { name: 'mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-capable', content: 'yes' },
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black-translucent' },
        { name: 'apple-mobile-web-app-title', content: 'Gencko' },
        { name: 'theme-color', content: '#E8440A' }
      ],
      link: [
        { rel: 'preconnect', href: 'https://cdn.jsdelivr.net' },
        { rel: 'dns-prefetch', href: 'https://cdn.jsdelivr.net' },
        {
          rel: 'icon',
          href: '/pwa/icon-192.png'
        },
        {
          rel: 'apple-touch-icon',
          href: '/pwa/apple-touch-icon.png'
        },
        { rel: 'stylesheet', href: '/fonts/site.css' }
      ],
      script: [
        // GA4 已移到 plugins/ga-deferred.client.ts 延遲到 requestIdleCallback 後載入
        // 不再阻擋首屏渲染（原本 156 KB 同步 script + 269ms 主執行緒）
        // Organization 結構化資料（品牌身份，GEO / Knowledge Panel 基礎）
        {
          type: 'application/ld+json',
          innerHTML: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Organization',
            '@id': ORG_AT_ID,
            name: SITE_NAME,
            alternateName: ['Gencko Studio', 'GENCKO'],
            url: SITE_URL,
            logo: BRAND_LOGO_URL,
            description: SITE_DESCRIPTION,
            sameAs: SOCIAL_SAME_AS
          })
        },
        {
          key: 'site-website',
          type: 'application/ld+json',
          innerHTML: serializeJsonLd({
            '@context': 'https://schema.org',
            '@type': 'WebSite',
            '@id': WEBSITE_AT_ID,
            url: `${SITE_URL}/`,
            name: SITE_NAME,
            alternateName: 'Gencko Studio',
            inLanguage: 'zh-TW',
            publisher: { '@id': ORG_AT_ID }
          })
        }
      ]
    }
  }
})
