// SPDX-License-Identifier: MIT
// 關卡編輯器 E2E：表單填寫、驗證橫幅、判定預檢（需先 build leveleditor）。
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('http://localhost:4175/')
})

test('載入：關卡表單與至少兩組對照句欄位', async ({ page }) => {
  await expect(page.locator('#f-id')).toBeVisible()
  await expect(page.locator('.pair-row')).toHaveCount(2)
  await expect(page.locator('.q-row')).toHaveCount(1)
})

test('填出合格關卡：驗證轉綠、ZN 即時預覽、判定預檢生效', async ({ page }) => {
  await expect(page.locator('#validate')).toContainText(/尚有問題|至少 2 組/)
  await page.fill('#f-id', 'e2e-level')
  await page.fill('#f-title', 'E2E 關')
  await page.locator('.pair-row').nth(0).locator('textarea[data-k="zn"]').fill('林.n ||')
  await page.locator('.pair-row').nth(0).locator('input[data-k="zh"]').fill('森林。')
  await page.locator('.pair-row').nth(1).locator('textarea[data-k="zn"]').fill('山.n 水.n ||')
  await page.locator('.pair-row').nth(1).locator('input[data-k="zh"]').fill('山與水。')
  await page.locator('.q-row').nth(0).locator('textarea[data-k="zn"]').fill('火.n')
  await page.locator('.q-row').nth(0).locator('input[data-k="answer"]').fill('火')
  await expect(page.locator('#validate')).toContainText('驗證通過')
  await expect(page.locator('.pair-row .preview svg path').first()).toBeVisible()
  await page.locator('.q-row .test-input').fill('火')
  await expect(page.locator('.judge-out')).toHaveText(/✔/)
  await page.locator('.q-row .test-input').fill('灰')
  await expect(page.locator('.judge-out')).toHaveText(/✘/)
})

test('壞 ZN 即時顯示繁中錯誤且驗證不通過', async ({ page }) => {
  await page.locator('.pair-row').nth(0).locator('textarea[data-k="zn"]').fill('Q99.n ||')
  await expect(page.locator('.pair-row .preview .zn-err')).not.toBeEmpty()
  await expect(page.locator('#validate')).toContainText(/尚有問題|找不到/)
})
