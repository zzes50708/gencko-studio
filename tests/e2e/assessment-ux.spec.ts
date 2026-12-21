import { test, expect } from './fixtures/public-test'
import { QUIZ_DATA } from '../../utils/quiz'

test.use({ baseURL: process.env.UX_BASE_URL || 'http://[::1]:3000', reducedMotion: 'reduce' })

test('飼養評估返回保留答案並維持題目焦點', async ({ page }) => {
  await page.goto('/qs')
  await page.waitForTimeout(800)
  await page.locator('.qs-option-btn').first().click()
  await expect(page.locator('.qs-step-count')).toContainText('02')
  await expect(page.locator('.qs-question-text')).toBeFocused()
  await page.locator('.qs-nav-btn').click()
  await expect(page.locator('.qs-option-btn[aria-pressed="true"]')).toHaveCount(1)
  expect(
    await page.evaluate(
      () => Object.keys(JSON.parse(localStorage.getItem('gencko_qs_progress_v3')!).answers).length
    )
  ).toBe(1)
})

test('飼養評估立即儲存下一題，離頁後不再覆寫答案進度', async ({ page }) => {
  await page.goto('/qs')
  const readProgress = () => page.evaluate(() => localStorage.getItem('gencko_qs_progress_v3'))
  await page.locator('.qs-option-btn').first().click()
  const saved = await readProgress()
  expect(JSON.parse(saved!).step).toBe(1)
  expect(Object.keys(JSON.parse(saved!).answers)).toHaveLength(1)
  await page.locator('.qs-toolbar-back').dispatchEvent('click')
  await expect(page).toHaveURL(/start-here/)
  await page.waitForTimeout(350)
  expect(await readProgress()).toBe(saved)
})

test('飼養評估修復損壞進度，保留有效作答並回到首個缺答', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('gencko_qs_progress_v3', JSON.stringify({
      step: -1, ts: Date.now(), finished: true, editingResult: true,
      answers: { t1: { optionId: 't1a', score: 999 }, t2: null, obsolete: {} },
      shuffled: { t2: [] }
    }))
  })
  await page.goto('/qs')
  await expect(page.locator('.qs-step-count')).toContainText('02')
  await expect(page.locator('.qs-option-btn')).toHaveCount(QUIZ_DATA.questions[1]!.options.length)
  await page.locator('.qs-option-btn').first().click()
  await expect(page.locator('.qs-step-count')).toContainText('03')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('gencko_qs_progress_v3')!))
  expect(Object.keys(saved.answers)).toEqual(['t1', 't2'])
  expect(saved.answers.t1.score).toBe(QUIZ_DATA.questions[0]!.options[0]!.score)
  expect(saved.finished).toBe(false)
})

for (const width of [320, 1440]) {
  test(`飼養評估 ${width}px 依修改後答案更新結果順序與焦點`, async ({ page }) => {
    const questions = QUIZ_DATA.questions
    const step = questions.length - 1
    const equipment = questions.find((q) => q.id === 'e1')!
    const risk = equipment.options.find((option) => option.risk === 'critical')!
    const safe = equipment.options[0]!
    const answers = Object.fromEntries(
      questions.slice(0, step).map((q) => {
        const option = q === equipment ? risk : q.options[0]!
        const { id: optionId, ...rest } = option
        return [q.id, { ...rest, qId: q.id, dim: q.dim, optionId, question: q.text }]
      })
    )
    await page.setViewportSize({ width, height: 800 })
    await page.addInitScript(
      ({ answers, step }) => {
        localStorage.setItem(
          'gencko_qs_progress_v3',
          JSON.stringify({ answers, step, ts: Date.now() })
        )
      },
      { answers, step }
    )
    await page.goto('/qs')
    await page.getByRole('button', { name: questions[step]!.options[0]!.label }).click()

    const heading = page.getByRole('heading', { name: '飼養前自我評估結果' })
    const leading = page.locator('.qs-result-wrap > section').first()
    const score = page.locator('.qs-result-box')
    const details = page.getByRole('heading', { name: '逐題作答', exact: true })
    await expect(heading).toBeFocused()
    await expect(leading.getByRole('heading', { name: '請先補齊關鍵準備' })).toBeVisible()
    await expect(leading.getByRole('link', { name: /分區測溫與控溫/ })).toHaveAttribute(
      'href',
      '/care#temp'
    )
    const leadingBox = (await leading.boundingBox())!
    expect((await score.boundingBox())!.y).toBeGreaterThanOrEqual(leadingBox.y + leadingBox.height)
    expect((await details.boundingBox())!.y).toBeGreaterThan((await score.boundingBox())!.y)
    await leading.getByRole('button', { name: '修改這題' }).click()
    await expect(page.locator('.qs-question-text')).toBeFocused()
    await page.getByRole('button', { name: safe.label }).click()
    await expect(heading).toBeFocused()
    await expect(leading.getByRole('heading', { name: '下一步' })).toBeVisible()
    await expect(leading.getByRole('link')).toHaveAttribute('href', '/buying-guide#pre-shipment')
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)

    const row = page.locator('.qs-answer-list li').filter({ hasText: equipment.text })
    await row.getByRole('button', { name: '修改這題' }).click()
    await page.getByRole('button', { name: risk.label }).click()
    await expect(heading).toBeFocused()
    await expect(leading.getByRole('heading', { name: '請先補齊關鍵準備' })).toBeVisible()
    await page.getByRole('button', { name: /重新評估/ }).click()
    await expect(page.locator('.qs-question-text')).toBeFocused()
    await expect(page.locator('.qs-question-text')).toHaveText(questions[0]!.text)
  })
}

test('健康問卷進度列滿版且不遮擋導覽下拉連結', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/health')
  await page.waitForTimeout(800)
  await page.getByRole('button', { name: '開始緊急快篩', exact: true }).click()
  expect((await page.locator('.h-quiz-toolbar').boundingBox())!.width).toBe(1440)
  await page.getByRole('button', { name: '工具選單' }).click()
  await page.getByRole('link', { name: '基因計算', exact: true }).first().click()
  await expect(page).toHaveURL(/calculator/)
})

for (const width of [320, 1440]) {
  test(`健康評估 ${width}px 首屏可直達醫院與快篩`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 568 : 900 })
    await page.goto('/health')
    const actions = page.getByRole('group', { name: '就醫與緊急快篩' })
    const hospital = actions.getByRole('link', { name: '查找醫院與電話', exact: true })
    const triage = actions.getByRole('button', { name: '開始緊急快篩', exact: true })
    for (const control of [hospital, triage]) {
      await expect(control).toBeInViewport({ ratio: 1 })
      const box = (await control.boundingBox())!
      expect(box.height).toBeGreaterThanOrEqual(44)
      expect(box.x + box.width).toBeLessThanOrEqual(width)
    }
    const modes = page.locator('.h-card-grid')
    const checkup = modes.getByRole('button', { name: /完整健康檢查/ })
    const purchase = modes.getByRole('button', { name: /購入前個體觀察/ })
    const guide = page.getByRole('heading', { name: /如何判讀守宮健康/ })
    const modesBox = (await modes.boundingBox())!
    expect((await guide.boundingBox())!.y).toBeGreaterThanOrEqual(modesBox.y + modesBox.height)
    await hospital.click()
    await expect(page).toHaveURL(/\/hospital$/)
    await page.goBack()
    await page.waitForFunction(() => {
      const app = (document.querySelector('#__nuxt') as any)?.__vue_app__
      return app && !app.config.globalProperties.$nuxt.isHydrating
    })
    await expect(page).toHaveURL(/\/health$/)
    await expect(actions).toBeVisible()
    await expect(actions.locator('xpath=ancestor-or-self::*[@inert]')).toHaveCount(0)
    await triage.click()
    await expect(page.getByRole('progressbar', { name: '問卷作答進度' })).toHaveAttribute(
      'aria-valuenow',
      '0'
    )
    const back = page.locator('.h-quiz-toolbar').getByRole('button', { name: '返回', exact: true })
    await back.click()
    await checkup.click()
    await expect(page.locator('.h-quiz-title')).toHaveText('完整健康檢查')
    await back.click()
    await purchase.click()
    await expect(page.locator('.h-quiz-title')).toHaveText('購入評估')
  })
}

test('舊健康草稿不可把缺答誤當作完成，也不計入過時的題目', async ({ page }) => {
  await page.addInitScript(() => sessionStorage.setItem('gencko_health_state_v1', JSON.stringify({
    mode: 'triage', ts: Date.now(), finished: true,
    answers: { triage: { lifeSign: 'seizure', removedQuestion: 'old' } }
  })))
  await page.goto('/health')
  await expect(page.locator('.h-quiz-toolbar')).toBeVisible()
  await expect(page.locator('.h-result')).toHaveCount(0)
  await expect(page.locator('.h-q-opt[aria-pressed="true"]')).toHaveCount(1)
  await expect.poll(() => page.evaluate(() => JSON.parse(sessionStorage.getItem('gencko_health_state_v1')!).answers.triage)).toEqual({ lifeSign: 'seizure' })
})
