import { PURCHASE_POLICY, purchaseRuleHref } from './customer-guidance'
import { FEED_SIZE_GUIDANCE, SHED_GUIDANCE } from './care'
import { STARTER_SPECIES_PATH } from './site-constants'
// --- 常見問題資料（三分類） ---

export const FAQ_CATEGORIES: {
  id: string
  title: string
  subtitle: string
  questions: { title: string; ans: string; guideLink?: string }[]
}[] = [
  // ════════════════════════════════════════
  // 🦎 守宮知識（新手飼養、健康、基因）
  // ════════════════════════════════════════
  {
    id: 'gecko',
    title: '🦎 守宮知識',
    subtitle: '新手飼養必看',
    questions: [
      {
        title: '守宮是什麼？',
        ans: `守宮是壁虎的別稱，豹紋守宮與肥尾守宮都以昆蟲為主食。寵物市場常見豹紋守宮與肥尾守宮，兩種都需要適合的飼養環境與長期照護。\n\n<a href="${STARTER_SPECIES_PATH}">比較豹紋守宮與肥尾守宮 →</a>`
      },
      {
        title: '守宮好養嗎？新手適合養嗎？',
        ans: '新手可以飼養豹紋守宮或肥尾守宮，前提是能穩定控溫、接受餵活餌，並每天觀察牠的狀況。帶回家前，先讓飼養箱實際運作，確認溫度穩定，備妥躲避屋、飲水和餌料。\n\n📖 <a href="/qs">飼養前評估 →</a> ・ <a href="/care">飼養指南 →</a>'
      },
      {
        title: '養守宮大概要多少錢？',
        ans: '養守宮的預算可分成三筆：個體售價、初期設備費和持續照護費。個體售價因品系與基因組合而異，請查詢商城的個體頁。\n初期要準備飼養箱、加熱與控溫設備、躲避屋和水盆。日後還有餌料、鈣粉與維他命等耗材，也要預留電費和就醫費用。\n\n📖 <a href="/shop">選購守宮 →</a> ・ <a href="/care">查看飼養設備 →</a>'
      },
      {
        title: '豹紋守宮適合新手飼養嗎？',
        ans: '非常適合。豹紋守宮是全球最受歡迎的入門爬蟲之一，原因如下：\n1. 體型適中、個性溫馴，容易上手互動。\n2. 食物取得容易（蟋蟀、杜比亞蟑螂在網路或寵物店均可購得）。\n3. 設備完善時，在台灣的氣候條件下相對容易維持適當溫濕度。\n但「好養」的前提是正確的設備、知識準備與長期照護，建議入手前先做足功課。\n\n📖 <a href="/articles">查看相關專欄文章 →</a>'
      },
      {
        title: '飼養箱需要多大？溫度要設定幾度？',
        ans: '依物種與個體大小準備飼養箱，保留冷熱區與濕躲避處。測溫時分開記錄熱區底材接觸面與冷區空氣。\n\n<a href="/care#env" class="btn-app btn-app--text">查看箱體與濕度 →</a> ・ <a href="/care#temp" class="btn-app btn-app--text">查看溫度梯度 →</a>'
      },
      {
        title: '守宮底材怎麼選？哪些不能用？',
        ans: '豹紋與肥尾守宮都可先用紙巾，方便清潔與觀察排泄。避免容易隨餌料誤吞的細碎底材，例如細沙。\n\n<a href="/care#env" class="btn-app btn-app--text">查看底材與環境配置 →</a>'
      },
      {
        title: '豹紋守宮吃什麼？多久餵一次？',
        ans: `豹紋守宮可用蟋蟀、杜比亞蟑螂作主食。${FEED_SIZE_GUIDANCE}餵食頻率和份量依年齡、體況及體重趨勢調整。\n\n<a href="/care#food" class="btn-app btn-app--text">查看分齡餵食表與營養補充 →</a>`
      },
      {
        title: '守宮多久脫一次皮？脫皮卡住怎麼辦？',
        ans: `蛻皮頻率隨年齡、成長與體況改變。提供乾淨、微濕的濕躲避處，保留通風與乾燥區。${SHED_GUIDANCE}\n\n<a href="/care#env" class="btn-app btn-app--text">查看濕躲避處配置 →</a> ・ <a href="/hospital">尋找醫院 →</a>`
      },
      {
        title: '守宮突然不吃東西正常嗎？',
        ans: '拒食可能與適應、脫皮、繁殖、溫度或疾病有關，不能只以天數判定安全。先確認環境與紀錄體重；幼體、持續掉重或合併虛弱、腹脹、呼吸異常時，請及早聯絡爬蟲獸醫，不必等滿數週。\n\n<a href="/articles/ART-002">拒食排查 →</a> ・ <a href="/health">健康評估 →</a>'
      },
      {
        title: '豹紋守宮的壽命有多長？',
        ans: '良好飼養條件下，母守宮平均壽命10~12年，公守宮可達 15–20 年甚至更久。\n這意味著飼養前需做好長期照顧的準備與承諾，守宮不是一時衝動的購買決定。'
      },
      {
        title: '豹紋守宮和肥尾守宮有什麼差別？',
        ans: `兩者都是地棲守宮。豹紋守宮的品系較多，肥尾守宮需要更留意環境濕度與餌料適應。\n\n<a href="${STARTER_SPECIES_PATH}">比較兩種守宮 →</a>`
      },
      {
        title: '什麼是白化？顯性和隱性基因有什麼差別？',
        ans: '守宮基因分三種遺傳模式：\n● 隱性：需要雙份基因才會表現，攜帶者（Het）外觀正常。常見品系：川普白化、日蝕、無紋。\n● 顯性：單份即可表現。常見品系：WY。\n● 共顯性：單份一種表現，雙份另一種表現。常見品系：馬克雪花。\n注意：三種白化（川普、貝爾、雨水）互配不會產出白化後代。\n\n📖 <a href="/genes">基因圖鑑 →</a> ・ <a href="/calculator">基因計算機 →</a>'
      },
      {
        title: '如何判斷守宮是否健康？',
        ans: '以下為可觀察指標，不能排除潛在疾病或取代獸醫檢查：\n1. 尾巴飽滿圓潤\n2. 眼睛明亮清澈，無分泌物\n3. 皮膚乾淨，無卡皮或傷口\n4. 晨暮出沒活動，有覓食慾望\n5. 排便規律，糞便成形，尿酸為白色固體\n\n📖 <a href="/articles/ART-001">隱孢子蟲與牙籤尾：正確判斷守宮健康 →</a> ・ <a href="/health">健康評估工具 →</a>'
      },
      {
        title: '什麼時候需要帶守宮去看獸醫？',
        ans: '以下情況請立即就醫：\n● 腹部明顯腫脹或硬塊\n● 口腔有膿、黏液或惡臭\n● 後肢無力、顫抖或癱瘓\n● 眼睛腫脹、凹陷或持續緊閉\n● 呼吸急促或張嘴呼吸\n● 2 週內體重明顯下降\n\n📖 <a href="/articles/ART-001">隱孢子蟲完整指南 →</a> ・ <a href="/hospital">全台特寵醫院地圖 →</a> ・ <a href="/health">健康評估工具 →</a>'
      },
      {
        title: '代謝性骨病（MBD）是什麼？怎麼預防？',
        ans: '代謝性骨病（MBD）可能出現後肢顫抖、下顎或骨骼變軟、食慾下降等症狀。長期鈣質或維生素 D₃ 補充不足，可能增加發生風險。依個體狀況、產品標示與 UVB 條件安排補充；若出現疑似症狀，請儘快諮詢特寵獸醫。\n\n<a href="/care#food" class="btn-app btn-app--text">查看營養補充條件 →</a>'
      }
    ]
  },

  // ════════════════════════════════════════
  // 💻 官網使用說明
  // ════════════════════════════════════════
  {
    id: 'website',
    title: '💻 官網使用說明',
    subtitle: '功能操作指南',
    questions: [
      {
        title: '如何使用守宮基因計算機？',
        ans: '前往官網「基因計算機」頁面，分別輸入親代的基因組合，系統會自動計算出所有可能後代的基因型與出現機率（%）。\n支援豹紋守宮與肥尾守宮常見基因，包含川普白化、貝爾白化、雨水白化、日蝕、馬克雪花等。\n\n🧬 <a href="/calculator">立即使用基因計算機 →</a>'
      },
      {
        title: '如何找到附近的特寵醫院？',
        ans: '前往官網「特寵醫院」頁面，可依縣市與區域篩選，快速找到附近具有爬蟲診療能力的動物醫院。\n每間醫院資訊包含電話、地址與 Google 地圖導航連結。建議就醫前先致電確認是否有爬蟲診療經驗，並詢問是否需要預約。\n\n🏥 <a href="/hospital">立即查詢特寵醫院 →</a>'
      },
      {
        title: '如何參與線上競標？',
        ans: '前往「線上競標」選擇場次，使用 LINE 登入，首次向官方 LINE 傳送驗證碼完成驗證後即可出價；同一 LINE 帳號只需驗證一次，棄標等限制仍適用。預約場次須等開標後才能出價；結標前 3 分鐘內有有效出價，原結標時間延長 3 分鐘。\n得標後請複製得標確認訊息至官方 LINE 領標，並於最終結標後 24 小時內付款。\n直購價僅供聯絡工作室詢問，點擊不會保留個體或結束競標。\n\n🔨 <a href="/auction">立即前往競標 →</a>'
      },
      {
        title: '如何收藏心儀的守宮？',
        ans: '在選購頁面的守宮卡片上點擊「收藏」，即可加入收藏清單。收藏資料儲存在目前裝置，無需登入即可使用。\n在選購頁面上方開啟「只看收藏」，即可快速查看所有收藏的個體。'
      },
      {
        title: '如何同時比較多隻守宮？',
        ans: '在選購頁面的守宮卡片上點擊「加入比較」，即可加入比較清單（最多 3 隻）。選好後，畫面下方會浮出比較列，點擊「前往比較（N）」進入並排比較頁面。\n比較頁面會並排顯示品系、性別、出生日期、基因、售價與操作按鈕。\n\n🦎 <a href="/shop">立即前往挑選 →</a>'
      },
      {
        title: '如何把官網加到手機主畫面（App 模式）？',
        ans: '【Android】使用 Chrome 瀏覽官網，點擊右上角三點選單 → 「加入主畫面」或「安裝應用程式」。\n【iOS iPhone/iPad】使用 Safari 瀏覽官網，點擊下方分享按鈕 → 「加入主畫面」。\n安裝後以全螢幕 App 模式開啟，享受無廣告的最佳瀏覽體驗。'
      },
      {
        title: '如何登入會員？支援哪些登入方式？',
        ans: '官網支援 LINE 與 Google 登入。新的競標出價僅限 LINE 帳號；Google 保留管理員登入與歷史競標紀錄查閱。\nLINE 登入後，首次出價前須向官方帳號傳送一次驗證碼，以確認聯絡身分；往後不用重複驗證。得標後仍須複製得標確認訊息至官方 LINE 領標。\n收藏與瀏覽紀錄儲存在使用中的裝置，不會隨登入帳號同步。'
      },
      {
        title: '如何查看出標記錄？',
        ans: '使用出價時的帳號登入，前往「我的專區」的「競標」分頁，查看自己的最高出價、出價次數與場次狀態。新出價請使用 LINE 帳號；過去以 Google 出價的紀錄，仍須用原 Google 帳號查看，兩個帳號的紀錄不會自動合併。\n若沒有紀錄，請先確認登入的帳號是否正確；載入失敗時可按重試。'
      }
    ]
  },

  // ════════════════════════════════════════
  // 🛒 購買與售後
  // ════════════════════════════════════════
  {
    id: 'purchase',
    title: '🛒 購買與售後',
    subtitle: '訂購流程與保障',
    questions: [
      {
        title: '購買前的須知與權益？（必讀）',
        ans: '附上個體 ID 向官方 LINE 詢問目前狀態、進食與排便紀錄，再確認付款和交接安排。',
        guideLink: purchaseRuleHref('pre-shipment')
      },
      {
        title: '運送方式與包裝安全嗎？',
        ans: PURCHASE_POLICY.shipping,
        guideLink: purchaseRuleHref('delivery')
      },
      {
        title: '運送風險與退款機制為何？',
        ans: `若個體運送中死亡或斷尾，請保留開箱影片並於${PURCHASE_POLICY.reportDeadline}透過官方 LINE 回報。`,
        guideLink: purchaseRuleHref('transport-issues')
      },
      {
        title: '收到後發現個體有缺陷怎麼辦？',
        ans: `發現事前未告知的缺陷，請保留開箱影片並於${PURCHASE_POLICY.reportDeadline}回報，以供確認退款條件。`,
        guideLink: purchaseRuleHref('defects')
      },
      {
        title: '選育個體長大後顏色不如預期？',
        ans: PURCHASE_POLICY.color,
        guideLink: purchaseRuleHref('color')
      },
      {
        title: '性別判斷準確率如何？',
        ans: '亞成體與成體依可辨識特徵判斷。幼體的孵化溫度僅供參考，仍不保證性別。',
        guideLink: purchaseRuleHref('pre-shipment')
      },
      {
        title: '可以先付訂金保留個體嗎？',
        ans: PURCHASE_POLICY.reservation,
        guideLink: purchaseRuleHref('reservation')
      },
      {
        title: 'Gencko Studio 有實體店面嗎？',
        ans: 'Gencko Studio 目前沒有實體店面。購買守宮可預約面交或安排宅配，面交以新北市三重區為主。請先透過官方 LINE 確認個體編號與交付時間。',
        guideLink: purchaseRuleHref('delivery')
      }
    ]
  }
]

// 扁平化陣列（向後相容）
export const FAQ_DATA = FAQ_CATEGORIES.flatMap((c) => c.questions)

// 沿用頁面分享參數。分類內保留原索引，新增問題時接在末尾。
export const FAQ_SOURCES = FAQ_CATEGORIES.flatMap(category =>
  category.questions.map((question, index) => {
    const id = `${category.id}-${index}`
    return {
      question,
      id,
      path: `/faq?question=${id}#faq-question-${id}`
    }
  })
)
