// SPDX-License-Identifier: MIT
// 組字器 E2E：載入、拼字、ZN 雙向同步、錯誤處理、.zn 檔開啟（需先 build editor）。
import { promises as fs } from 'node:fs'
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('http://localhost:4173/')
})

test('載入：180 張字根卡與三個分頁', async ({ page }) => {
  await expect(page.locator('.root-card').first()).toBeVisible()
  expect(await page.locator('.root-card').count()).toBe(180)
  for (const tab of ['字根', '單字設定', '行編輯']) {
    await expect(page.locator('.tab', { hasText: tab })).toBeVisible()
  }
})

test('點字根卡→單字設定→加入此行：ZN 框同步', async ({ page }) => {
  await page.locator('.root-card[data-code="B01"]').click()
  await page.locator('.tab', { hasText: '單字設定' }).click()
  await expect(page.locator('.word-preview svg path').first()).toBeVisible()
  await page.locator('#btn-add-word').click()
  await expect(page.locator('#zn-text')).toHaveValue(/B01/, { timeout: 5000 })
})

test('ZN 框雙向同步：貼上句子立即重排', async ({ page }) => {
  await page.locator('#zn-text').fill('@now 人.n ||')
  await expect(page.locator('#preview svg')).toBeVisible()
  await expect(page.locator('#preview svg path').first()).toBeVisible()
  await expect(page.locator('#zn-text')).toHaveValue('@now 人.n ||')
})

test('非法 ZN：繁中錯誤顯示且不清空輸入', async ({ page }) => {
  await page.locator('#zn-text').fill('Q99.n')
  await expect(page.locator('#zn-error')).not.toBeEmpty()
  await expect(page.locator('#zn-error')).toContainText(/找不到|錯誤/)
  await expect(page.locator('#zn-text')).toHaveValue('Q99.n')
})

test('開啟 .zn 檔：註解忽略、畫面重排', async ({ page }, testInfo) => {
  const file = await testInfo.outputPath('load.zn')
  await fs.writeFile(file, '// 註解\n@now 人.n ||\n', 'utf8')
  await page.setInputFiles('#file-zn', file)
  await expect(page.locator('#zn-text')).toHaveValue('@now B01.n ||')
  await expect(page.locator('#preview svg path').first()).toBeVisible()
  await expect(page.locator('#zn-error')).toBeEmpty()
})
