// SPDX-License-Identifier: MIT
// 解碼遊戲 E2E：載入、答對 read 題、order 題重排（需先 build game）。
import { expect, test } from '@playwright/test'

test.beforeEach(async ({ page }) => {
  await page.goto('http://localhost:4174/')
})

test('首頁列出三個關卡', async ({ page }) => {
  await expect(page.locator('.level-card').first()).toBeVisible()
  expect(await page.locator('.level-card').count()).toBe(3)
})

test('第一關：答對 q1 顯示已解並更新進度', async ({ page }) => {
  await page.locator('.level-card[data-level="l1-roots"]').click()
  await expect(page.locator('.question[data-q="q1"] .zn svg path').first()).toBeVisible()
  await page.locator('.question[data-q="q1"] input').fill('火')
  await page.locator('.question[data-q="q1"] .submit').click()
  await expect(page.locator('.question[data-q="q1"] .ok')).toBeVisible()
  await expect(page.locator('.play-head')).toContainText('1/14')
})

test('第三關 order 題：正確順序送出後過關（該題）', async ({ page }) => {
  await page.locator('.level-card[data-level="l3-story09"]').click()
  const q = page.locator('.question[data-q="q9"]')
  await expect(q.locator('.card').first()).toBeVisible()
  // 正確順序＝原始索引 0,1,2：依 data-wi 點擊
  for (const wi of ['0', '1', '2']) {
    await q.locator(`.card[data-wi="${wi}"]`).click()
  }
  await q.locator('.submit').click()
  await expect(q.locator('.ok')).toBeVisible()
})

test('主持人模式：大字投影與提示揭示', async ({ page }) => {
  await page.locator('.level-card[data-level="l1-roots"]').click()
  await page.locator('#btn-host').click()
  await expect(page.locator('#host-overlay')).toBeVisible()
  await expect(page.locator('#host-stage svg path').first()).toBeVisible()
  await page.locator('#host-hint').click()
  await expect(page.locator('#host-hints')).toContainText(/提示：/)
})
