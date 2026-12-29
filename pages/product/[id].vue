<script setup>
import { showNotice } from '~/utils/brand-dialog'
import { useCopyFeedback } from '~/composables/useCopyFeedback'
const beginCopy = useCopyFeedback()
import { SITE_NAV_LABELS } from '~/utils/site-navigation'
import { PURCHASE_POLICY, purchaseRuleHref } from '~/utils/customer-guidance'
import { geneReferenceLink } from '~/utils/gene-reference'
import { computed, ref, onMounted, onBeforeUnmount, onServerPrefetch, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useHead, useLazyAsyncData, useSupabaseClient } from '#imports'
import { useMainStore } from '~/stores/useMainStore'
import { getCleanUrl, getImageSrcset, getDirectImageUrl, tryImageOrigin } from '~/utils/image'
import { serializeJsonLd } from '~/utils/structured-data'
import { productSearchState } from '~/utils/product-search'
import { getBrand, getOrgRef } from '~/utils/seo-schemas'
import { absUrl } from '~/utils/site-constants'
import { formatAnimalSex, formatAnimalPreviewSex, getAnimalSexTone } from '~/utils/incubation-sex'
import { getAnimalInquiryLink, getAnimalInquiryText } from '~/utils/animal-inquiry'
import { auctionState } from '~/utils/auction-presentation'
import { withRetry } from '~/utils/supabase-retry'
import { animalGallery, readWithAnimalGallery } from '~/utils/animal-gallery.mjs'
import {
  FEATURED_ANIMAL_PRICE_TEXT,
  isFeaturedAnimal,
  publicAnimalPrice
} from '~/utils/featured-animal'

const route = useRoute()
const formatProductPrice = (amount) =>
  amount == null || amount === '' || !Number.isFinite(Number(amount))
    ? '售價未登錄'
    : `NT$ ${Number(amount).toLocaleString('zh-TW')}`
const { catalogReturn, returnToCatalog, compareTarget } = useCatalogReturn()
const store = useMainStore()
const track = useAnalytics()
const supabase = useSupabaseClient()

const productId = String(route.params.id || '').trim()
const isHydrated = ref(false)
const mainPhotoRef = ref(null)

// 展場設定於 SSR 先載入到 store，避免個體頁價格「先顯示原價再切成提示」的閃爍
const siteSettingsRequest = useLazyAsyncData('product-site-settings', async () => {
  try {
    const { data, error } = await withRetry(
      (signal) =>
        supabase.from('site_settings').select('*').limit(1).abortSignal(signal).maybeSingle(),
      { retries: 0, timeoutMs: 3000, label: 'product-site-settings' }
    )
    if (error) return null
    return data || null
  } catch (e) {
    return null
  }
})
const { data: siteSettingsData, pending: siteSettingsPending } = siteSettingsRequest
const syncSiteSettings = (settings) => {
  if (settings) store.siteSettings = settings
}
if (import.meta.server) {
  onServerPrefetch(async () => {
    await siteSettingsRequest
    syncSiteSettings(siteSettingsData.value)
  })
} else {
  watch(siteSettingsData, syncSiteSettings, { immediate: true })
}

const productRequest = useLazyAsyncData(`product-${productId}`, async () => {
  if (!productId) return null
  try {
    const { data, error } = await withRetry(
      (signal) =>
        readWithAnimalGallery(
          (fields) =>
            supabase
              .from('site_public_animals')
              .select(fields)
              .eq('id', productId)
              .abortSignal(signal)
              .maybeSingle(),
          'id, species, morph, genes, gender_type, gender_value, birthday, listing_price, status, note, image_url, created_at, photo_updated_at, tags'
        ),
      { retries: 0, timeoutMs: 8000, label: 'product' }
    )

    if (error) throw error
    if (!data) {
      console.warn('[product] 查無此個體或查詢失敗:', productId, error?.message)
      return null
    }

    return {
      ID: String(data.id || '').trim(),
      Species: data.species,
      Morph: data.morph,
      Genes: Array.isArray(data.genes) ? data.genes : [],
      GenderType: data.gender_type,
      GenderValue: data.gender_value,
      Birthday: data.birthday,
      ListingPrice: publicAnimalPrice(data),
      Tags: data.tags,
      Status: data.status,
      Note: data.note,
      ImageURL: data.image_url,
      Images: data.images,
      CreatedDate: data.created_at,
      PhotoUpdatedAt: data.photo_updated_at || null
    }
  } catch (e) {
    console.error('[product] 載入失敗:', e)
    throw e
  }
})
const { data: currentProduct, pending, error: productError, refresh: retryProduct } = productRequest

// 目錄在返回頁面或重新連線後更新時，詳情的售價與售出狀態也同步更新。
watch(
  () => store.inv,
  (rows) => {
    if (!store.inventoryLoaded || store.dataError || productError.value || pending.value) return
    currentProduct.value = rows.find((item) => item.ID === productId) || null
  }
)

// 將日期／時間字串統一顯示為 YYYY-MM-DD（取不到則回傳空字串）
const fmtDate = (v) => {
  const m = String(v || '').match(/\d{4}-\d{2}-\d{2}/)
  return m ? m[0] : ''
}

const productModules = computed(() => {
  const p = currentProduct.value
  if (!p) return null
  let geneArray = Array.isArray(p.Genes) ? p.Genes : typeof p.Genes === 'string' ? [p.Genes] : []
  return {
    identity: {
      id: p.ID,
      morph: p.Morph,
      genes: geneArray,
      gender: p.GenderType,
      genderValue: p.GenderValue,
      birth: p.Birthday || '未登錄',
      uploadedAt: fmtDate(p.PhotoUpdatedAt),
      note: p.Note || ''
    },
    visuals: {
      list: animalGallery(p.ImageURL, p.Images)
    },
    health: {
      statement: PURCHASE_POLICY.health
    },
    expectations: {
      notice: '守宮發色變化大，圖片僅供當下參考，請向官方索取最新照片'
    },
    transaction: {
      price: p.ListingPrice,
      status: p.Status
    }
  }
})

// 物種對應 productCategory（Google product taxonomy 沒有「守宮」分類，用通用爬蟲分類）
const speciesToCategory = (species) => {
  if (!species) return '寵物 > 爬蟲 > 守宮'
  return `寵物 > 爬蟲 > 守宮 > ${species}`
}

const siteData = computed(() => {
  if (currentProduct.value) {
    const p = currentProduct.value
    const sexSym = p.GenderType === '公' ? '♂' : p.GenderType === '母' ? '♀' : ''
    const listing = productSearchState(p, store.isExhibitionMode)
    const title = [p.Species, `${p.Morph}${sexSym}`, p.ID].filter(Boolean).join('｜')
    const geneStr = (p.Genes || []).join('、')
    const { price } = listing
    const desc = `${p.Species || '守宮'} ${p.ID}｜${p.Morph}（${formatAnimalSex(p, { fallback: '性別未定' })}）。${listing.summary}${p.Birthday ? `孵化日 ${p.Birthday}。` : ''}${geneStr ? `基因組合：${geneStr}。` : ''}`
    const images = [
      ...new Set(
        animalGallery(p.ImageURL, p.Images)
          .map((source) => getCleanUrl(source, 1200))
          .filter(Boolean)
          .map((src) => (src.startsWith('/') ? absUrl(src) : src))
      )
    ]
    const img = images[0]
    const url = absUrl('/product/' + encodeURIComponent(p.ID))

    // 動態組裝 additionalProperty
    const addProp = []
    if (geneStr) addProp.push({ '@type': 'PropertyValue', name: '基因組合', value: geneStr })
    if (p.GenderType)
      addProp.push({
        '@type': 'PropertyValue',
        name: '性別',
        value: formatAnimalSex(p)
      })
    if (p.Birthday) addProp.push({ '@type': 'PropertyValue', name: '孵化日', value: p.Birthday })
    if (p.Species) addProp.push({ '@type': 'PropertyValue', name: '物種', value: p.Species })

    const product = {
      '@type': 'Product',
      '@id': `${url}#product`,
      name: `${p.Morph}${geneStr ? `（${geneStr}）` : ''} ${sexSym} - ${p.ID}`.trim(),
      ...(images.length ? { image: images } : {}),
      description: desc,
      sku: p.ID,
      productID: p.ID,
      category: speciesToCategory(p.Species),
      brand: getBrand(),
      ...(addProp.length ? { additionalProperty: addProp } : {}),
      ...(price
        ? {
            offers: {
              '@type': 'Offer',
              '@id': `${url}#offer`,
              url: url,
              priceCurrency: 'TWD',
              price,
              availability: 'https://schema.org/InStock',
              businessFunction: 'http://purl.org/goodrelations/v1#Sell',
              areaServed: { '@type': 'Country', name: 'Taiwan' },
              seller: getOrgRef()
            }
          }
        : {})
    }

    // WebPage 包覆，並聲明 SpeakableSpecification
    const webPageLd = {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': url,
      url: url,
      name: title,
      inLanguage: 'zh-TW',
      isPartOf: { '@type': 'WebSite', '@id': 'https://www.genckobreeding.com/#website' },
      primaryImageOfPage: img ? { '@type': 'ImageObject', url: img } : undefined,
      mainEntity: product,
      speakable: {
        '@type': 'SpeakableSpecification',
        cssSelector: ['.prod-title', '.record-facts']
      }
    }

    const breadcrumb = {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: '首頁',
          item: 'https://www.genckobreeding.com/home'
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: SITE_NAV_LABELS['/shop'],
          item: 'https://www.genckobreeding.com/shop'
        },
        { '@type': 'ListItem', position: 3, name: p.Morph, item: url }
      ]
    }

    return {
      title,
      listing,
      desc,
      img,
      url,
      script: [
        { type: 'application/ld+json', innerHTML: serializeJsonLd(webPageLd) },
        { type: 'application/ld+json', innerHTML: serializeJsonLd(breadcrumb) }
      ]
    }
  }

  return {
    title: productError.value ? '個體資料暫時無法載入' : '找不到此商品',
    desc: productError.value ? '請稍後重試，或返回選購列表。' : '該商品可能已下架或不存在。',
    img: 'https://wsrv.nl/?url=raw.githubusercontent.com%2Fzzes50708%2Fgencko-assets%2Fmain%2Fimg%2F11.png&w=1200&h=630&fit=contain&bg=e6e3e3&output=webp&q=85',
    url: `https://www.genckobreeding.com/product/${productId}`,
    script: []
  }
})

useHead(() => {
  const price = siteData.value.listing?.price
  return {
    meta: price
      ? [
          { property: 'product:price:amount', content: String(price) },
          { property: 'product:price:currency', content: 'TWD' },
          { name: 'twitter:label1', content: '價格' },
          { name: 'twitter:data1', content: `NT$ ${price}` }
        ]
      : []
  }
})

useHead({
  title: computed(() => siteData.value.title),
  meta: [
    { name: 'description', content: computed(() => siteData.value.desc) },
    // Open Graph（FB 用 og:type=product 才會把商品資訊獨立解析）
    { property: 'og:title', content: computed(() => siteData.value.title) },
    { property: 'og:description', content: computed(() => siteData.value.desc) },
    { property: 'og:image', content: computed(() => siteData.value.img) },
    { property: 'og:image:alt', content: computed(() => `${siteData.value.title} - 守宮個體照片`) },
    { property: 'og:url', content: computed(() => siteData.value.url) },
    { property: 'og:type', content: 'product' },
    {
      property: 'product:availability',
      content: computed(() =>
        currentProduct.value?.Status === 'ForSale' ? 'in stock' : 'out of stock'
      )
    },
    { property: 'product:brand', content: 'Gencko Breeding Studio' },
    // Twitter Card
    { name: 'twitter:card', content: 'summary_large_image' },
    { name: 'twitter:title', content: computed(() => siteData.value.title) },
    { name: 'twitter:description', content: computed(() => siteData.value.desc) },
    { name: 'twitter:image', content: computed(() => siteData.value.img) },
    { name: 'twitter:label2', content: '狀態' },
    { name: 'twitter:data2', content: computed(() => siteData.value.listing?.status) }
  ],
  link: [{ rel: 'canonical', href: computed(() => siteData.value.url) }],
  script: computed(() => siteData.value.script)
})

const fmtSex = (i) => formatAnimalSex(i)
const getSexCls = (i) => getAnimalSexTone(i)

const matchedAuctionId = computed(() => {
  if (!currentProduct.value || currentProduct.value.Status !== 'Auction') return null
  const pid = currentProduct.value.ID
  const active = (store.auctionList || []).filter((a) => auctionState(a).status === 'active')
  return active.find((a) => a.animal_id === pid)?.id || null
})

const normalizeMorphName = (value) =>
  String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[\s·・\-_/（）()]+/g, '')

const getMorphSimilarity = (source, candidate) => {
  const a = normalizeMorphName(source)
  const b = normalizeMorphName(candidate)
  if (!a || !b) return 0
  if (a === b) return 1

  const shorterLength = Math.min(a.length, b.length)
  const longerLength = Math.max(a.length, b.length)
  if (a.includes(b) || b.includes(a)) return 0.8 + (shorterLength / longerLength) * 0.19
  if (shorterLength === 1) return 0

  const toBigrams = (text) =>
    Array.from({ length: text.length - 1 }, (_, index) => text.slice(index, index + 2))
  const aBigrams = toBigrams(a)
  const remaining = toBigrams(b)
  let matches = 0

  for (const bigram of aBigrams) {
    const matchIndex = remaining.indexOf(bigram)
    if (matchIndex === -1) continue
    matches += 1
    remaining.splice(matchIndex, 1)
  }

  return (2 * matches) / (aBigrams.length + (b.length - 1))
}

const relatedProducts = computed(() => {
  if (!currentProduct.value || !(store.inv || []).length) return []
  const p = currentProduct.value
  const pGenes = Array.isArray(p.Genes) ? p.Genes : []
  const availStatuses = ['ForSale', 'Auction', 'Reserved']

  return (store.inv || [])
    .filter((i) => i.ID !== p.ID && i.Species === p.Species && availStatuses.includes(i.Status))
    .map((i) => {
      const iGenes = Array.isArray(i.Genes) ? i.Genes : []
      const sharedGenes = pGenes.filter((g) => iGenes.includes(g)).length
      return {
        ...i,
        _morphSimilarity: getMorphSimilarity(p.Morph, i.Morph),
        _sharedGenes: sharedGenes
      }
    })
    .filter((i) => i._morphSimilarity > 0 || i._sharedGenes > 0)
    .sort(
      (a, b) =>
        b._morphSimilarity - a._morphSimilarity ||
        b._sharedGenes - a._sharedGenes ||
        (b.ImageURL ? 1 : 0) - (a.ImageURL ? 1 : 0) ||
        String(a.ID).localeCompare(String(b.ID))
    )
    .slice(0, 8)
})

const isWishlisted = computed(() =>
  currentProduct.value?.ID ? (store.wishlist || []).includes(currentProduct.value.ID) : false
)

const toggleWishlist = () => {
  const id = currentProduct.value?.ID
  if (!id) return

  track(isWishlisted.value ? 'favorite_remove' : 'favorite_add', {
    item_id: id,
    surface: 'product'
  })

  if (isWishlisted.value) {
    store.wishlist = (store.wishlist || []).filter((itemId) => itemId !== id)
  } else {
    store.wishlist = [...(store.wishlist || []), id]
  }

  if (import.meta.client) {
    try {
      localStorage.setItem('gencko_wishlist', JSON.stringify(store.wishlist))
    } catch {
      /* 儲存被拒絕時仍可在本次瀏覽使用收藏，不中斷個體頁。 */
    }
  }
}

onMounted(() => {
  isHydrated.value = true
  // 直接開啟個體連結時，也需要商城資料計算相似個體。
  void store.ensureInventoryLoaded()
  // SSR 圖片可能早於觸控事件綁定失敗，掛載時補查一次。
  const photo = mainPhotoRef.value
  if (photo?.complete && photo.naturalWidth === 0) onMainPhotoError(photo)
  armPhotoDeadline()
})

watch(
  () => (isHydrated.value ? currentProduct.value?.ID : null),
  (id) => {
    if (!id) return
    store.history = [id, ...(store.history || []).filter((x) => x !== id)].slice(0, 50)
    try {
      localStorage.setItem('gencko_history', JSON.stringify(store.history))
    } catch (e) {}
  },
  { flush: 'post' }
)

const shareStatus = ref('')
const manualShareUrl = ref('')
const shareLink = async () => {
  shareStatus.value = ''
  manualShareUrl.value = ''
  const feedback = beginCopy()
  const url = window.location.href
  if (navigator.share) {
    try {
      await navigator.share({
        title: siteData.value.title,
        text: siteData.value.desc,
        url: window.location.href
      })
      return
    } catch (err) {
      if (err?.name === 'AbortError') return
    }
  }
  try {
    if (!feedback.current() || url !== window.location.href) return
    await navigator.clipboard.writeText(window.location.href)
    if (!feedback.current() || url !== window.location.href) return
    feedback.success()
    shareStatus.value = '連結已複製'
  } catch {
    if (!feedback.current() || url !== window.location.href) return
    shareStatus.value = '請選取下方連結手動複製。'
    manualShareUrl.value = window.location.href
  }
}
const selectedPhotoIndex = ref(0)
const activePhoto = computed(() => {
  const photos = productModules.value?.visuals.list
  return photos?.[selectedPhotoIndex.value] || photos?.[0]
})
const photoFailed = ref(false)
const responsivePhoto = ref(true)
const directPhoto = ref(false)
let photoDeadline
const clearPhotoDeadline = () => clearTimeout(photoDeadline)
const armPhotoDeadline = () => {
  clearPhotoDeadline()
  const image = mainPhotoRef.value
  if (!image?.isConnected || photoFailed.value || (image.complete && image.naturalWidth > 0)) return
  photoDeadline = setTimeout(() => onMainPhotoError(image), 8000)
}
watch([activePhoto, responsivePhoto, directPhoto, photoFailed], armPhotoDeadline, { flush: 'post' })
onBeforeUnmount(clearPhotoDeadline)
const onMainPhotoError = (image) => {
  if (image && mainPhotoRef.value !== image) return
  const hasCandidates = !!getImageSrcset(activePhoto.value)
  const origin = getDirectImageUrl(getCleanUrl(activePhoto.value))
  // 掛載補查及原生 error 可能指向同一個舊候選；不能把它誤判為原尺寸也失敗。
  if (hasCandidates && image?.hasAttribute('srcset') !== responsivePhoto.value) return
  if (responsivePhoto.value && hasCandidates) responsivePhoto.value = false
  else if (!directPhoto.value && origin && origin !== getCleanUrl(activePhoto.value))
    directPhoto.value = true
  else photoFailed.value = true
}
const retryMainPhoto = () => {
  responsivePhoto.value = true
  directPhoto.value = false
  photoFailed.value = false
}
watch(activePhoto, retryMainPhoto, { flush: 'sync' })
const failedRelatedPhotos = ref(new Set())
const markRelatedFailed = (id, event) => {
  if (tryImageOrigin(event.target)) return
  failedRelatedPhotos.value = new Set([...failedRelatedPhotos.value, id])
}
const isCompared = computed(() => (store.compareList || []).includes(productId))
const toggleCompare = () => store.toggleCompare(productId)

const inquiryCopyStatus = ref('')
const copyInquiry = async () => {
  if (!currentProduct.value) return
  inquiryCopyStatus.value = ''
  const feedback = beginCopy()
  const inquiry = () =>
    currentProduct.value &&
    getAnimalInquiryText(currentProduct.value, { hidePrice: store.isExhibitionMode })
  const text = inquiry()
  try {
    await navigator.clipboard.writeText(text)
    if (!feedback.current() || text !== inquiry()) return
    feedback.success()
    inquiryCopyStatus.value = '已複製個體 ID 與連結，可貼到私訊。'
  } catch {
    if (!feedback.current() || text !== inquiry()) return
    inquiryCopyStatus.value = '無法自動複製，請複製上方 ID 與網址。'
  }
}

const generatedImage = ref(null)
const isGenerating = ref(false)
const promoPagePath = route.path
const promoTriggerEl = ref(null)
const promoModal = useHistoryModal('product-promo')
const promoDialogEl = promoModal.dialog

const generatePromo = async () => {
  if (!currentProduct.value || isGenerating.value || route.path !== promoPagePath) return
  isGenerating.value = true
  try {
    const canvas = document.createElement('canvas')
    canvas.width = 1080
    canvas.height = 1080
    const ctx = canvas.getContext('2d')
    const loadPromoImage = (url) =>
      new Promise((resolve, reject) => {
        const image = new Image()
        image.crossOrigin = 'Anonymous'
        const timer = setTimeout(() => {
          image.onload = image.onerror = null
          reject(new Error('圖卡圖片載入逾時'))
        }, 10000)
        image.onload = () => {
          clearTimeout(timer)
          resolve(image)
        }
        image.onerror = () => {
          clearTimeout(timer)
          reject(new Error('圖卡圖片無法載入'))
        }
        image.src = url
      })
    const photo = productModules.value.visuals.list[0]
    let img
    try {
      img = await loadPromoImage(photo ? getCleanUrl(photo) : '/logo.png')
    } catch (error) {
      if (!photo || route.path !== promoPagePath) throw error
      img = await loadPromoImage('/logo.png')
    }
    if (route.path !== promoPagePath) return
    const imgAreaHeight = 820
    ctx.filter = 'blur(40px)'
    const bgScale = Math.max(1080 / img.width, imgAreaHeight / img.height)
    const bgW = img.width * bgScale
    const bgH = img.height * bgScale
    ctx.drawImage(img, (1080 - bgW) / 2, (imgAreaHeight - bgH) / 2, bgW, bgH)
    ctx.filter = 'none'
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)'
    ctx.fillRect(0, 0, 1080, imgAreaHeight)
    const scale = Math.min(1080 / img.width, imgAreaHeight / img.height)
    const w = img.width * scale
    const h = img.height * scale
    const x = (1080 - w) / 2
    const y = (imgAreaHeight - h) / 2
    ctx.shadowColor = 'rgba(0, 0, 0, 0.5)'
    ctx.shadowBlur = 20
    ctx.shadowOffsetY = 10
    ctx.drawImage(img, x, y, w, h)
    ctx.shadowColor = 'transparent'
    ctx.fillStyle = '#FF4500'
    ctx.fillRect(0, imgAreaHeight, 1080, 1080 - imgAreaHeight)
    ctx.fillStyle = '#FFFFFF'
    ctx.textAlign = 'left'
    ctx.font = 'bold 75px sans-serif'
    ctx.fillText(productModules.value.identity.morph.substring(0, 16), 50, 930)
    ctx.font = 'bold 45px sans-serif'
    const genderVal = formatAnimalSex(currentProduct.value, { disclaimer: false, detail: false })
    if (genderVal && genderVal !== '未定') {
      ctx.fillText(`性別：${genderVal}`, 50, 1010)
    }
    ctx.textAlign = 'right'
    ctx.font = 'bold 65px Arial, sans-serif'
    ctx.fillText('GENCKO', 1030, 930)
    ctx.font = 'bold 65px Arial, sans-serif'
    ctx.fillText('STUDIO', 1030, 1000)
    generatedImage.value = canvas.toDataURL('image/jpeg', 0.9)
    promoModal.open()
  } catch (err) {
    if (route.path !== promoPagePath) return
    console.error('圖卡生成失敗', err)
    showNotice('圖片生成失敗，可能是因為網路跨域限制。')
  } finally {
    isGenerating.value = false
  }
}

const closePromo = () => promoModal.close()

useContentResponse(currentProduct, pending, productError, productRequest)

// 正反向鍵盤移動時，讓整個操作項避開固定導覽。
function revealProductFocus({ target }) {
  if (target instanceof HTMLElement && target.matches(':focus-visible')) {
    target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
  }
}
</script>

<template>
  <div class="site-document-page product-root-container" @focusin="revealProductFocus">
    <div class="product-page-wrapper">
      <div
        v-if="isHydrated && (pending || siteSettingsPending)"
        class="detail-read-state"
        style="text-align: center; color: #888"
      >
        <div class="loader" style="margin: 0 auto 20px auto"></div>
        <p>正在尋找這隻守宮的資料...</p>
        <TheBackButton
          fallback="/shop/all"
          text="返回商城列表"
          style="margin: 20px auto; justify-content: center"
        />
      </div>

      <div v-else-if="productError" class="product-read-error" role="alert">
        <h1>個體資料載入失敗</h1>
        <button type="button" class="btn-app btn-app--secondary btn-app--sm" @click="retryProduct">
          重試資料
        </button>
        <TheBackButton fallback="/shop/all" text="返回商城列表" />
      </div>
      <div
        v-else-if="!currentProduct"
        class="detail-read-state"
        style="text-align: center; color: #888"
      >
        <h1>找不到此守宮</h1>
        <p>該商品可能已下架或不存在。</p>
        <TheBackButton
          fallback="/shop/all"
          text="返回商城列表"
          style="margin: 20px auto; justify-content: center"
        />
      </div>

      <div
        v-else-if="!productModules"
        class="detail-read-state"
        style="text-align: center; color: #888"
      >
        <div class="loader" style="margin: 0 auto 20px auto"></div>
        <p>資料載入中，請稍候...</p>
      </div>

      <div v-else class="prod-container">
        <div class="prod-topbar">
          <nav class="specimen-breadcrumb" aria-label="個體導覽">
            <NuxtLink no-prefetch to="/shop">選購分類</NuxtLink>
            <span aria-hidden="true">/</span>
            <NuxtLink no-prefetch :to="catalogReturn" @click.capture="returnToCatalog">
              個體清單
            </NuxtLink>
            <span aria-hidden="true">/</span>
            <span>{{ productModules.identity.id }}</span>
          </nav>
          <span
            v-if="productModules.visuals.list.length > 1"
            class="photo-position"
            aria-live="polite"
          >
            照片 {{ selectedPhotoIndex + 1 }} / {{ productModules.visuals.list.length }}
          </span>
        </div>

        <div class="prod-layout specimen-layout">
          <div class="portraits">
            <div class="prod-img-box">
              <div v-if="productModules.transaction.status === 'Sold'" class="sold-stamp">
                SOLD OUT
              </div>
              <div class="prod-img-link" v-if="activePhoto && !photoFailed">
                <PhotoLens :src="getCleanUrl(activePhoto, 1600)" fit="contain">
                  <img
                    :key="activePhoto + ':' + responsivePhoto + ':' + directPhoto"
                    ref="mainPhotoRef"
                    :src="
                      directPhoto
                        ? getDirectImageUrl(getCleanUrl(activePhoto))
                        : getCleanUrl(activePhoto)
                    "
                    :srcset="responsivePhoto ? getImageSrcset(activePhoto) : undefined"
                    sizes="(max-width: 767px) calc(100vw - 32px), 48vw"
                    :alt="`${productModules.identity.morph}（${productModules.identity.id}）`"
                    @error="onMainPhotoError($event.target)"
                    @load="$event.target === mainPhotoRef && clearPhotoDeadline()"
                    class="prod-main-img"
                    loading="eager"
                    :fetchpriority="selectedPhotoIndex === 0 ? 'high' : 'auto'"
                    decoding="async"
                  />
                </PhotoLens>
              </div>
              <div v-else class="product-photo-fallback">
                {{ photoFailed ? '照片載入失敗' : '尚無照片' }}
                <button
                  v-if="photoFailed"
                  type="button"
                  class="btn-app btn-app--secondary btn-app--sm"
                  @click="retryMainPhoto"
                >
                  重試照片
                </button>
              </div>
            </div>
            <div
              v-if="productModules.visuals.list.length > 1"
              class="product-gallery-thumbs"
              role="group"
              aria-label="個體照片"
            >
              <button
                v-for="(photo, index) in productModules.visuals.list"
                :key="photo"
                type="button"
                class="btn-app btn-app--icon btn-app--toggle"
                :aria-label="`顯示第 ${index + 1} 張照片`"
                :aria-pressed="photo === activePhoto"
                @click="selectedPhotoIndex = index"
              >
                <ArticleImage
                  :src="getCleanUrl(photo, 160)"
                  alt=""
                  loading="lazy"
                  sizes="64px"
                  empty-text="無法載入"
                />
              </button>
            </div>
          </div>
          <div class="prod-info-box dossier">
            <div class="specimen-heading">
              <header class="prod-header">
                <span class="prod-id">
                  {{ currentProduct.Species }}　/　{{ productModules.identity.id }}
                </span>
                <h1 class="prod-title">{{ productModules.identity.morph }}</h1>
              </header>
              <div class="prod-price-area">
                <template v-if="productModules.transaction.status === 'Sold'">
                  <div class="price">
                    {{
                      productModules.transaction.price == null ||
                      productModules.transaction.price === ''
                        ? '售價未登錄'
                        : `NT$ ${productModules.transaction.price}`
                    }}
                  </div>
                  <span class="status-badge s-sold">已售出</span>
                </template>
                <template v-else-if="productModules.transaction.status === 'Auction'">
                  <span class="status-badge s-auction">
                    {{ matchedAuctionId ? '競標中' : '場次待確認' }}
                  </span>
                </template>
                <template v-else-if="productModules.transaction.status === 'Reserved'">
                  <span class="status-badge">已預訂</span>
                </template>
                <template v-else-if="productModules.transaction.status === 'SelfKeep'">
                  <span class="status-badge s-nfs">非賣（自留）</span>
                </template>
                <template v-else>
                  <div v-if="isFeaturedAnimal(currentProduct)" class="price">
                    {{ FEATURED_ANIMAL_PRICE_TEXT }}
                  </div>
                  <div v-else-if="store.isExhibitionMode" class="price exhibition-price">
                    {{ store.exhibitionNote }}
                  </div>
                  <div v-else class="price">
                    {{ formatProductPrice(productModules.transaction.price) }}
                  </div>
                </template>
              </div>
            </div>
            <div class="prod-actions">
              <p v-if="shareStatus" role="status">{{ shareStatus }}</p>
              <input
                v-if="manualShareUrl"
                :value="manualShareUrl"
                readonly
                aria-label="手動複製個體連結"
                @focus="$event.target.select()"
              />
              <NuxtLink
                no-prefetch
                v-if="productModules.transaction.status === 'Auction'"
                :to="matchedAuctionId ? `/auction/${matchedAuctionId}` : '/auction'"
                class="btn-app btn-app--primary btn-app--lg btn-buy-lg"
              >
                {{ matchedAuctionId ? '前往競標場次' : '查看競標列表' }}
                <span class="prod-action-arrow" aria-hidden="true">↗</span>
              </NuxtLink>
              <a
                v-else-if="
                  productModules.transaction.status === 'ForSale' ||
                  productModules.transaction.status === 'Auction'
                "
                :href="
                  getAnimalInquiryLink(store.lineLink, currentProduct, {
                    hidePrice: store.isExhibitionMode
                  })
                "
                target="_blank"
                class="btn-app btn-app--primary btn-app--lg btn-buy-lg"
                rel="noopener noreferrer"
              >
                私訊購買（Line）
                <span class="prod-action-arrow" aria-hidden="true">↗</span>
              </a>

              <div class="action-sub-buttons">
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--toggle btn-app--md btn-compare"
                  :aria-pressed="isCompared"
                  @click="toggleCompare"
                >
                  <span class="prod-selection-mark" aria-hidden="true">
                    {{ isCompared ? '✓' : '+' }}
                  </span>
                  {{ isCompared ? '移出比較' : '加入比較' }}
                </button>
                <button
                  type="button"
                  class="btn-app btn-app--ghost btn-app--toggle btn-app--md btn-wishlist"
                  :aria-pressed="isWishlisted"
                  :aria-label="isWishlisted ? '取消收藏此個體' : '收藏此個體'"
                  @click="toggleWishlist"
                >
                  <FavoriteHeart :filled="isWishlisted" />
                  {{ isWishlisted ? '已收藏' : '收藏' }}
                </button>
              </div>
              <NuxtLink
                v-if="isCompared"
                class="btn-app btn-app--text"
                no-prefetch
                :to="compareTarget"
              >
                查看比較（{{ store.compareList.length }} / 3） →
              </NuxtLink>
            </div>
            <section class="specimen-description" aria-label="個體資料">
              <h2 class="sr-only">個體資料</h2>
              <dl class="record-facts">
                <div>
                  <dt>物種</dt>
                  <dd>{{ currentProduct.Species }}</dd>
                </div>
                <div>
                  <dt>性別</dt>
                  <dd class="sex-val" :class="getSexCls(currentProduct)">
                    {{ fmtSex(currentProduct) }}
                  </dd>
                </div>
                <div>
                  <dt>出生日期</dt>
                  <dd class="birth-val">{{ productModules.identity.birth }}</dd>
                </div>
                <div>
                  <dt>照片更新</dt>
                  <dd>
                    {{ productModules.identity.uploadedAt || '未登錄，購買前可索取最新影像' }}
                  </dd>
                </div>
              </dl>
              <div v-if="productModules.identity.genes.length" class="gene-tag-row">
                <strong>基因</strong>
                <template v-for="g in productModules.identity.genes" :key="g">
                  <NuxtLink
                    no-prefetch
                    v-if="geneReferenceLink(g, currentProduct.Species)"
                    :to="geneReferenceLink(g, currentProduct.Species)"
                    class="gene-pill ui-press ui-compact"
                  >
                    {{ g }}
                  </NuxtLink>
                  <span v-else class="gene-pill">{{ g }}</span>
                </template>
              </div>
              <h2 v-if="productModules.identity.note" class="note-heading">個體說明</h2>
              <p v-if="productModules.identity.note" class="prod-note">
                {{ productModules.identity.note }}
              </p>
            </section>
            <p class="prod-identity-notice">{{ productModules.expectations.notice }}</p>
            <div class="product-utilities">
              <details data-disclosure class="specimen-tools">
                <summary>
                  分享與更多
                  <span aria-hidden="true">＋</span>
                </summary>
                <div class="specimen-tools-actions">
                  <button
                    type="button"
                    class="btn-app btn-app--secondary btn-app--md btn-share"
                    @click="shareLink"
                  >
                    分享連結
                  </button>
                  <button
                    type="button"
                    ref="promoTriggerEl"
                    class="btn-app btn-app--secondary btn-app--md btn-promo"
                    @click="generatePromo"
                    :disabled="isGenerating"
                  >
                    {{ isGenerating ? '⏳ 生成中...' : '產生圖卡' }}
                  </button>
                </div>
                <button
                  type="button"
                  class="btn-app btn-app--secondary btn-app--sm"
                  @click="copyInquiry"
                >
                  複製詢問內容（含 ID 與連結）
                </button>
              </details>
              <p v-if="inquiryCopyStatus" role="status" style="font-size: 12px; margin: 0">
                {{ inquiryCopyStatus }}
              </p>
            </div>
            <aside
              v-if="productModules.transaction.status === 'ForSale'"
              class="specimen-purchase-summary"
              aria-label="個體購買與收件提醒"
            >
              <div>
                <span class="micro">01　/　確認個體</span>
                <p>
                  <strong>本次詢問個體 {{ productModules.identity.id }}</strong>
                  。 請先核對目前狀態及此個體的基因、性別紀錄，可向官方 LINE 索取最新影像。
                </p>
              </div>
              <div>
                <span class="micro">02　/　準備收件</span>
                <p>{{ PURCHASE_POLICY.preparation }}</p>
              </div>
              <a :href="purchaseRuleHref('unboxing')" class="btn-app btn-app--secondary">
                查看開箱與售後規定 →
              </a>
            </aside>
          </div>
        </div>
        <StudioRecords v-if="currentProduct" :item="currentProduct" />
        <section v-if="relatedProducts.length > 0" class="related-section">
          <div class="more-head">
            <div>
              <span class="micro">同物種・相近品系或基因</span>
              <h2>相似個體推薦</h2>
            </div>
            <NuxtLink no-prefetch to="/shop/all" class="btn-app btn-app--ghost">
              查看更多 ↗
            </NuxtLink>
          </div>
          <div class="related-grid">
            <NuxtLink
              no-prefetch
              v-for="item in relatedProducts"
              :key="item.ID"
              :to="`/product/${item.ID}`"
              class="related-card ui-card"
              style="text-decoration: none; color: inherit"
            >
              <div class="related-img-wrap">
                <img
                  v-if="item.ImageURL && !failedRelatedPhotos.has(item.ID)"
                  @error="markRelatedFailed(item.ID, $event)"
                  :src="getCleanUrl(item.ImageURL, 700)"
                  :alt="item.Morph"
                  loading="lazy"
                  decoding="async"
                />
                <div v-else class="related-img-placeholder">🦎</div>
                <span v-if="item.Status === 'Sold'" class="rel-badge rel-sold">售出</span>
                <span v-else-if="item.Status === 'Auction'" class="rel-badge rel-auction">
                  競標
                </span>
              </div>
              <div class="related-info">
                <div class="kin">
                  {{ item.ID }}
                  <span v-if="item._sharedGenes">{{ item._sharedGenes }} 項共同基因</span>
                </div>
                <div class="related-card-heading">
                  <div class="related-morph" :title="item.Morph">{{ item.Morph }}</div>
                  <span class="related-card-arrow" aria-hidden="true">↗</span>
                </div>
                <div class="related-meta">
                  <span aria-label="生日">{{ item.Birthday || '未登錄' }}</span>
                  <span aria-label="性別或孵化溫度">{{ formatAnimalPreviewSex(item) }}</span>
                </div>
                <div class="related-price">
                  <span v-if="store.isExhibitionMode" style="color: var(--pri)">展場中</span>
                  <span v-else-if="isFeaturedAnimal(item)">{{ FEATURED_ANIMAL_PRICE_TEXT }}</span>
                  <span v-else-if="item.Status === 'ForSale'">
                    {{ formatProductPrice(item.ListingPrice) }}
                  </span>
                  <span v-else-if="item.Status === 'Auction'" style="color: var(--pri)">
                    競標中
                  </span>
                  <span v-else-if="item.Status === 'Reserved'">已預訂</span>
                  <span v-else>已售出</span>
                </div>
              </div>
            </NuxtLink>
          </div>
        </section>
      </div>

      <Teleport to="body">
        <dialog
          ref="promoDialogEl"
          class="promo-modal-overlay ui-modal ui-panel"
          aria-labelledby="promo-dialog-title"
          @cancel.prevent="closePromo"
          @click.self="closePromo"
        >
          <div v-if="generatedImage" class="promo-modal-content" tabindex="-1" @click.stop>
            <button
              type="button"
              class="btn-app btn-app--ghost btn-app--sm btn-close-promo"
              autofocus
              aria-label="關閉宣傳圖卡"
              @click="closePromo"
            >
              <span aria-hidden="true">✕</span>
            </button>
            <h3 id="promo-dialog-title" style="color: var(--txt); margin-top: 10px">
              📸 宣傳圖卡已生成
            </h3>
            <p style="color: var(--txt); opacity: 0.8; font-size: 0.9rem">
              請長按圖片儲存（或點擊右鍵另存），
              <br />
              即可完美分享至 IG 限時動態！
            </p>
            <img
              :src="generatedImage"
              alt="Promo Result"
              class="promo-result-img"
              loading="lazy"
              decoding="async"
            />
          </div>
        </dialog>
      </Teleport>
    </div>
  </div>
</template>

<style scoped>
.product-root-container :focus-visible {
  scroll-margin-block: calc(var(--site-nav-height, 64px) + env(safe-area-inset-top, 0px) + 12px)
    12px;
}
@media (max-width: 767px) {
  .product-root-container :focus-visible {
    scroll-margin-block: 12px calc(var(--mobile-nav-height, 62px) + 12px);
  }
}

.product-gallery-thumbs {
  display: flex;
  gap: 8px;
  padding: 8px 2px 4px;
  overflow-x: auto;
}
.product-gallery-thumbs button {
  flex: 0 0 64px;
  height: 64px;
  padding: 3px;
  border: 2px solid var(--bd);
  background: var(--card-bg-solid);
  color: var(--txt);
  cursor: pointer;
}
.product-gallery-thumbs button[aria-pressed='true'] {
  border-color: var(--pri);
}
.product-gallery-thumbs button:focus-visible {
  outline: 2px solid var(--pri);
  outline-offset: 1px;
}
.product-gallery-thumbs button :deep(img) {
  width: 100%;
  height: 100%;
  object-fit: contain;
}
.product-root-container {
  padding-bottom: 20px;
}
.product-photo-fallback {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  aspect-ratio: 1;
  width: 100%;
  max-height: 40svh;
  background: var(--card-bg);
  color: var(--txt-muted);
  font-size: 13px;
}
.product-photo-fallback button,
.product-read-error button {
  min-height: 44px;
  padding: 8px 14px;
}
.detail-read-state,
.product-read-error {
  padding: 40px 0;
  text-align: center;
}
dialog.promo-modal-overlay {
  margin: auto;
  width: min(560px, calc(100vw - 24px));
  max-height: calc(100dvh - 24px);
  padding: 24px;
  background: var(--card-bg-solid);
  color: var(--txt);
  border: 1px solid var(--bd);
  overflow: auto;
}
.promo-modal-content {
  position: relative;
  padding-top: 24px;
  text-align: center;
}
.btn-close-promo {
  position: absolute;
  top: -12px;
  right: -12px;
  min-width: 44px;
  min-height: 44px;
}
.promo-result-img {
  display: block;
  max-width: 100%;
  height: auto;
  margin: auto;
}

.product-root-container {
  --soft: color-mix(in srgb, var(--txt) 5%, var(--bg-dark));
  color: var(--txt);
}
.prod-container {
  width: 100%;
  max-width: none;
}
.specimen-breadcrumb,
.prod-price-area,
.gene-tag-row,
.action-sub-buttons,
.specimen-tools-actions,
.more-head,
.related-card-heading,
.kin,
.related-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.specimen-breadcrumb {
  padding: 0;
  font-size: 14px;
  color: var(--txt-muted);
}
.specimen-breadcrumb a {
  color: inherit;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  min-height: 44px;
}
.prod-topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  column-gap: 8px;
  margin-bottom: 6px;
}
.specimen-breadcrumb {
  min-width: 0;
  overflow-wrap: anywhere;
}
.photo-position {
  color: var(--txt-muted);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.product-root-container .prod-layout {
  display: grid;
  margin-top: 0;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: clamp(20px, 2.25vw, 44px);
  align-items: start;
}
#main-content .prod-layout .portraits {
  display: flex;
  flex-direction: row-reverse;
  align-items: start;
  justify-content: center;
  min-width: 0;
}
/* 主圖與縮圖各自計算尺寸，讓短螢幕的寬高一起受限。 */
#main-content .portraits .prod-img-box {
  flex: 0 1 auto;
  width: min(100%, clamp(360px, 72svh, 860px));
  aspect-ratio: 1;
  min-width: 0;
  border: 0;
  border-radius: 22px;
  background: var(--soft);
  box-shadow: none;
}
#main-content .portraits .prod-img-box:has(.product-photo-fallback) {
  max-width: 40svh;
}
.prod-img-link,
.product-photo-fallback {
  min-width: 0;
  overflow: hidden;
  border-radius: 22px;
  background: var(--soft);
}
.prod-main-img {
  display: block;
  aspect-ratio: 1;
  width: 100%;
  max-height: none;
  object-fit: contain;
}
.product-gallery-thumbs {
  flex-direction: column;
  padding: 3px;
  max-height: 70svh;
  overflow-y: auto;
  gap: 12px;
}
.product-gallery-thumbs button {
  width: 72px;
  height: 72px;
  flex-basis: 72px;
  border-radius: 16px;
}
.product-gallery-thumbs button :deep(img) {
  border-radius: 11px;
}
.sold-stamp,
.rel-badge {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 2;
  border-radius: 30px;
  background: var(--card-bg-solid);
  padding: 6px 12px;
  font-size: 13px;
}
.dossier {
  min-width: 0;
  padding: 0;
  background: none;
  overflow-wrap: anywhere;
}
.specimen-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px 16px;
  flex-wrap: wrap;
}
.prod-header {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}
.prod-id,
.micro,
.kin {
  font: 650 13px/1.5 var(--font-body-zh);
  letter-spacing: 0.06em;
  color: var(--pri);
}
#main-content .dossier h1.prod-title {
  margin: 4px 0 !important;
  font-size: var(--site-page-title-size) !important;
  line-height: var(--site-page-title-line) !important;
  color: var(--txt);
}
.prod-price-area {
  margin: 0;
  min-width: 0;
  font-variant-numeric: tabular-nums;
  color: var(--pri);
  font-size: clamp(21px, 1.9vw, 32px);
  font-weight: 700;
}
.record-facts {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  gap: 10px 16px;
  padding: var(--site-card-pad);
  background: var(--soft);
  border-radius: 18px;
}
.record-facts dt,
.prod-identity-notice,
.related-meta,
.kin {
  color: var(--txt-muted);
  font-size: 14px;
}
.record-facts dd {
  margin: 4px 0 0;
  font-size: 16px;
  font-weight: 600;
}
.gene-tag-row {
  margin-top: 10px;
  gap: 6px;
  font-size: 14px;
}
.gene-pill {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  max-width: 100%;
  padding: 6px 14px;
  background: var(--soft);
  border-radius: 22px;
  text-decoration: none;
  color: inherit;
}
a.gene-pill:after {
  content: '↗';
  margin-left: 6px;
  color: var(--pri);
}
.note-heading {
  margin: 10px 0 4px;
  font: 650 16px/1.4 var(--font-body-zh);
}
.prod-note {
  white-space: pre-line;
  line-height: 1.6;
  margin: 0;
}
.prod-identity-notice {
  margin: 8px 0;
  line-height: 1.6;
}
.prod-actions {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: 8px;
  margin: 12px 0;
}
.prod-actions > :not(.btn-buy-lg, .action-sub-buttons) {
  grid-column: 1/-1;
  min-width: 0;
  margin: 0;
}
.action-sub-buttons {
  flex-wrap: nowrap;
  gap: 8px;
  grid-column: 2;
}
.action-sub-buttons:first-child {
  grid-column: 1/-1;
}
.action-sub-buttons button,
.specimen-tools-actions button {
  flex: 1;
  min-height: 46px;
}
.specimen-tools {
  border-block: 1px solid var(--bd);
  font-size: 15px;
}
.specimen-tools summary {
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 48px;
  cursor: pointer;
}
.specimen-tools[open] summary span {
  rotate: 45deg;
}
.specimen-tools > button {
  width: 100%;
  margin: 10px 0;
}
.specimen-purchase-summary {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 18px;
  align-items: center;
  background: var(--soft);
  border-radius: 14px;
  padding: var(--site-card-pad);
  margin: 12px 0 0;
  overflow-wrap: anywhere;
}
.specimen-purchase-summary a {
  grid-column: 1 / -1;
  justify-self: start;
  min-height: 44px;
}
.specimen-purchase-summary p {
  margin: 4px 0 0;
  font-size: 15px;
  line-height: 1.55;
}
.related-section {
  margin-top: 20px;
  padding-top: 12px;
  border-top: 1px solid var(--bd);
}
.more-head,
.related-card-heading,
.kin {
  justify-content: space-between;
}
.more-head h2 {
  margin: 4px 0 0;
  font: 700 clamp(24px, 2vw, 38px)/1.3 var(--font-heading-zh);
}
.related-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px 16px;
  margin-top: 12px;
}
.related-img-wrap {
  aspect-ratio: 1;
  position: relative;
  border-radius: 18px;
  overflow: hidden;
  background: var(--soft);
}
.related-img-wrap img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}
.related-info {
  padding: 8px 2px 0;
  overflow-wrap: anywhere;
}
.kin span,
.related-price,
.related-card-arrow {
  color: var(--pri);
}
.related-card-heading {
  font-size: 19px;
  font-weight: 700;
  margin: 3px 0;
  flex-wrap: nowrap;
}
.related-meta {
  gap: 4px 12px;
}
.related-price {
  margin-top: 6px;
  font-size: 17px;
  font-weight: 700;
}
@media (prefers-reduced-motion: no-preference) {
  .prod-main-img {
    animation: show-photo var(--motion-duration-ui) var(--motion-ease-out);
  }
  @keyframes show-photo {
    from {
      opacity: 0.45;
    }
  }
  .related-img-wrap img {
    transition: scale var(--ui-settle) var(--ui-spring);
  }
}
@media (min-width: 768px) and (pointer: fine) and (hover: hover) {
  @media (prefers-reduced-motion: no-preference) {
    .related-card:hover img {
      scale: 1.045;
    }
  }
  .specimen-breadcrumb a:hover {
    color: var(--pri);
  }
}
@media (min-width: 1101px) and (min-height: 680px) {
  #main-content .prod-layout .portraits {
    position: sticky;
    top: calc(var(--site-nav-height, 64px) + 12px);
  }
}
@media (max-width: 1100px) {
  .prod-actions {
    grid-template-columns: 1fr;
  }
  .action-sub-buttons {
    grid-column: 1;
  }
  .product-gallery-thumbs {
    flex-direction: row;
    max-height: none;
    gap: 8px;
  }
  #main-content .prod-layout .portraits {
    flex-direction: column;
    align-items: stretch;
  }
  #main-content .portraits .prod-img-box {
    align-self: center;
  }
  .related-grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .specimen-purchase-summary {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 767px) {
  .product-root-container .prod-layout {
    grid-template-columns: minmax(0, 1fr);
    gap: 8px;
  }
  .specimen-breadcrumb {
    gap: 6px;
  }
  .prod-topbar {
    margin-bottom: 2px;
  }
  #main-content .portraits .prod-img-box {
    width: min(100%, 42svh);
  }
  .specimen-heading {
    gap: 4px 8px;
  }
  .prod-price-area {
    font-size: 21px;
  }
  .prod-actions {
    margin: 6px 0 10px;
    gap: 6px;
  }
  .specimen-breadcrumb {
    padding: 0;
    font-size: 13px;
  }
  .product-gallery-thumbs button {
    width: 56px;
    height: 56px;
    flex-basis: 56px;
  }

  #main-content .prod-layout .portraits {
    gap: 6px;
  }
  .record-facts {
    padding: 12px;
    gap: 8px;
  }
  .record-facts dd {
    font-size: 15px;
  }
  .specimen-purchase-summary {
    gap: 10px;
    margin-top: 10px;
  }
  .related-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px 12px;
  }
  .related-meta,
  .kin {
    font-size: 12px;
  }
  .related-card-heading {
    font-size: 16px;
  }
  .related-card-arrow {
    font-size: 14px;
  }
  .kin {
    gap: 4px;
  }
  .more-head .micro {
    font-size: 12px;
  }
}
</style>
