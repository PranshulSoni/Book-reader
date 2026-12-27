import { expect, test } from '@playwright/test'
import type { WatchBook } from '../src/watch'
import { makeEpub } from './epub'

test('sends the text, chapters and place to the Watch', async ({ page }) => {
  // Stands in for the iPhone app, which is what adds this handler.
  await page.addInitScript(() => {
    const watch = { postMessage: async (m: string) => (((window as any).sent = m), 'On its way.') }
    Object.defineProperty(window, 'webkit', { value: { messageHandlers: { watch } } })
  })
  await page.goto('/')
  await page.getByLabel('Choose EPUB books').setInputFiles({ name: 'a.epub', mimeType: 'application/epub+zip', buffer: makeEpub() })
  await page.locator('.shelf a').click()
  await expect(page.getByLabel('Place in book')).toBeEnabled()
  await page.getByRole('button', { name: 'Contents' }).click()
  await page.getByRole('button', { name: 'Chapter 2' }).click()
  await expect(page.locator('.position')).toContainText('Chapter 2')
  await page.waitForTimeout(500)
  const before = await page.getByLabel('Place in book').inputValue()
  await page.getByRole('button', { name: 'Next page' }).click()
  await expect(page.getByLabel('Place in book')).not.toHaveValue(before)
  await page.getByRole('link', { name: 'Library' }).click()
  await page.getByRole('button', { name: 'Send to Watch' }).click()
  await expect(page.getByRole('status')).toContainText('On its way.')

  const book: WatchBook = JSON.parse(await page.evaluate(() => (window as any).sent))
  expect(book.title).toBe('The Lamp')
  expect(book.chapters.map((c) => c.title)).toEqual(['Chapter 1', 'Chapter 2', 'Chapter 3'])
  expect(book.chunks[book.chapters[1].start]).toEqual({ t: 'Chapter 2', h: true })
  expect(book.start).toBeGreaterThan(book.chapters[1].start)
  expect(book.start).toBeLessThan(book.chapters[2].start)
  expect(Math.max(...book.chunks.map((c) => c.t.length))).toBeLessThanOrEqual(300)
  // Nothing lost: every paragraph arrives once and in order.
  const text = book.chunks.map((c) => c.t).join(' ')
  const found = [...text.matchAll(/Paragraph (\d)\.(\d+)\./g)].map((m) => `${m[1]}.${m[2]}`)
  expect(found).toEqual([1, 2, 3].flatMap((c) => Array.from({ length: 40 }, (_, i) => `${c}.${i + 1}`)))
})

test('hides the Watch button outside the iPhone app', async ({ page }) => {
  await page.goto('/')
  await page.getByLabel('Choose EPUB books').setInputFiles({ name: 'a.epub', mimeType: 'application/epub+zip', buffer: makeEpub() })
  await expect(page.locator('.shelf li')).toHaveCount(1)
  await expect(page.getByRole('button', { name: 'Send to Watch' })).toHaveCount(0)
})
