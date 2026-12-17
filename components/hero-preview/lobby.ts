import { auctionState } from '~/utils/auction-presentation'
import { GENES_DB } from '~/utils/genes-db'
import { LEOPARD_GECKO_GENES } from '~/utils/genetics/leopardgecko.config'
import { CALC_TYPES } from '~/utils/genes'
import type { MapHospital } from '~/utils/hospitalMap'

type Hospital = MapHospital & { geocode_source?: string }
type Auction = { status: string; start_time: string | null; end_time: string }
const species = '豹紋守宮'
const genes = LEOPARD_GECKO_GENES.filter(
  (g) => g.category !== 'bloodline' && g.type !== CALC_TYPES.BLOOD
)
const entries = Object.values(GENES_DB[species]).flat().length

export function useLobby(active: Ref<boolean>) {
  const client = useSupabaseClient()
  const hospitals = shallowRef<Hospital[]>()
  const auctions = shallowRef<Auction[]>()
  const sale = ref<number>()
  const stock = ref<number>()
  const now = ref(Date.now())
  const running = computed(
    () => auctions.value?.filter((a) => auctionState(a, now.value).status === 'active').length
  )
  const count = (n: number | undefined, label: string, empty: string, fallback: string) =>
    n == null ? fallback : n ? n + ' ' + label : empty
  const facts = computed(() => [
    count(running.value, '場競標進行中', '目前沒有進行中的競標', '查看競標場次'),
    '豹紋守宮可試算 ' + genes.length + ' 項基因',
    count(hospitals.value?.length, '家特寵院所收錄中', '院所名單待更新', '看診前請先電話確認'),
    '豹紋守宮圖鑑收錄 ' + entries + ' 筆詞條',
    count(stock.value, '隻豹紋守宮留種', '暫無豹紋守宮留種紀錄', '查看種群紀錄'),
    count(sale.value, '隻豹紋守宮在售', '目前沒有在售的豹紋守宮', '查看最新上架狀態')
  ])
  // 獨立完成各項讀取，任何一路逾時都不阻擋首屏或其他資料。
  watch(
    active,
    (visible, _, cleanup) => {
      if (!visible) return
      let request: AbortController | undefined
      function refresh() {
        request?.abort()
        const controller = (request = new AbortController())
        const signal = controller.signal
        const deadline = setTimeout(() => controller.abort(), 8000)
        async function read<T>(query: PromiseLike<T>, commit: (value: T | undefined) => void) {
          let result: T | undefined
          try {
            result = await query
          } catch {
            /* 由各幕提供離線文案 */
          }
          if (request === controller) commit(result)
        }
        const animals = (status: string) =>
          client
            .from('site_public_animals')
            .select('id', { head: true, count: 'exact' })
            .eq('species', species)
            .eq('status', status)
            .abortSignal(signal)
        void Promise.all([
          read(animals('ForSale'), (res) => {
            sale.value = res?.count ?? undefined
          }),
          read(animals('SelfKeep'), (res) => {
            stock.value = res?.count ?? undefined
          }),
          read(
            client
              .from('auctions')
              .select('status,start_time,end_time')
              .eq('status', 'active')
              .gt('end_time', new Date().toISOString())
              .abortSignal(signal),
            (res) => {
              auctions.value = Array.isArray(res?.data) ? res.data : undefined
            }
          ),
          read(
            $fetch<Hospital[]>('/api/public-page-data/hospitals', { signal, retry: 0 }),
            (rows) => {
              hospitals.value = Array.isArray(rows)
                ? rows.filter((row) => typeof row?.city === 'string')
                : undefined
            }
          )
        ]).finally(() => clearTimeout(deadline))
      }
      now.value = Date.now()
      refresh()
      const poll = setInterval(refresh, 60000)
      const tick = setInterval(() => {
        now.value = Date.now()
      }, 1000)
      window.addEventListener('online', refresh)
      cleanup(() => {
        const pending = request
        request = undefined
        pending?.abort()
        clearInterval(poll)
        clearInterval(tick)
        window.removeEventListener('online', refresh)
      })
    },
    { immediate: true }
  )
  return { facts, hospitals }
}
