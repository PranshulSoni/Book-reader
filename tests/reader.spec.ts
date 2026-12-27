import { expect, test, type Page } from '@playwright/test'
import { makeEpub } from './epub'

const epub = (buffer: Buffer, name = 'lamp.epub') => ({ name, mimeType: 'application/epub+zip', buffer })
const picker = (page: Page) => page.getByLabel('Choose EPUB books')
const place = (page: Page) => page.getByLabel('Place in book')
const at = async (page: Page) => Number(await place(page).inputValue())

async function addAndOpen(page: Page, buffer = makeEpub(), title = 'The Lamp') {
  await page.goto('/')
  await picker(page).setInputFiles(epub(buffer))
  await page.getByRole('link', { name: title }).first().click()
  await expect(place(page)).toBeEnabled()
}

async function turnForward(page: Page, times: number) {
  for (let i = 0; i < times; i++) {
    const before = await at(page)
    await page.getByRole('button', { name: 'Next page' }).click()
    await expect.poll(() => at(page)).toBeGreaterThan(before)
  }
}

/** The book frame, and the first paragraph visible on screen. */
const bookFrame = (page: Page) => page.frames().find((f) => f.url().startsWith('blob:'))!
const firstVisible = async (page: Page) =>
  bookFrame(page).evaluate(() => {
    const frame = window.frameElement!.getBoundingClientRect()
    return [...document.querySelectorAll('h1, p')].find((p) =>
      [...p.getClientRects()].some((r) => r.right + frame.left > 5),
    )?.textContent?.slice(0, 14)
  })

test('adds a book, turns pages and comes back to the same place', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (r) => {
    if (!/^(http:\/\/localhost:4173|blob:|data:)/.test(r.url())) outside.push(r.url())
  })
  await addAndOpen(page)
  await turnForward(page, 4)
  const [fraction, line] = [await at(page), await firstVisible(page)]
  expect(line).toMatch(/^Paragraph/)

  await page.reload()
  await expect(place(page)).toBeEnabled()
  await expect.poll(() => at(page)).toBeCloseTo(fraction, 2)
  expect(await firstVisible(page)).toBe(line)

  await page.getByRole('link', { name: 'Library' }).click()
  await expect(page.getByText('Continue reading')).toBeVisible()
  await expect(page.getByText(/% read, in “Chapter 1”/)).toBeVisible()
  expect(outside).toEqual([])
})

test('turns pages by tapping the sides and hides the controls from the middle', async ({ page }) => {
  await addAndOpen(page)
  const box = (await page.locator('foliate-view').boundingBox())!
  const tap = (x: number) => page.mouse.click(box.x + box.width * x, box.y + box.height / 2)
  const start = await at(page)
  await tap(0.9)
  await expect.poll(() => at(page)).toBeGreaterThan(start)
  await page.waitForTimeout(400) // a turn in progress ignores taps
  await tap(0.1)
  await expect.poll(() => at(page)).toBe(start)
  await page.waitForTimeout(400)
  await tap(0.5)
  await expect(page.locator('header.bar')).toHaveAttribute('inert', '')
  await tap(0.5)
  await expect(page.locator('header.bar')).not.toHaveAttribute('inert', '')
})

test('turns pages with the keyboard, even after clicking into the book', async ({ page }) => {
  await addAndOpen(page)
  const start = await at(page)
  await page.keyboard.press('ArrowRight')
  await expect.poll(() => at(page)).toBeGreaterThan(start)
  await page.waitForTimeout(400)
  const box = (await page.locator('foliate-view').boundingBox())!
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
  await page.keyboard.press('ArrowLeft')
  await expect.poll(() => at(page)).toBe(start)
})

test('jumps to a chapter and along the slider', async ({ page }) => {
  // A long title once pushed the buttons off the screen.
  const title = 'The Lamp and Everything After It, Including the Rain '.repeat(3).trim()
  await addAndOpen(page, makeEpub({ title }), title)
  await page.getByRole('button', { name: 'Contents' }).click()
  await page.getByRole('button', { name: 'Chapter 3' }).click()
  await expect(page.locator('.position')).toContainText('Chapter 3')
  expect(await firstVisible(page)).toBe('Chapter 3')
  await place(page).focus()
  await page.keyboard.press('Home')
  await expect(page.locator('.position')).toContainText('Chapter 1')
})

test('keeps text size and theme, and keeps the place when the text grows', async ({ page }) => {
  await addAndOpen(page)
  await turnForward(page, 3)
  const before = await at(page)
  const look = () =>
    bookFrame(page).evaluate(() => {
      const p = getComputedStyle(document.querySelector('p')!)
      return { size: parseFloat(p.fontSize), color: p.color }
    })
  const { size } = await look()
  await page.getByRole('button', { name: 'Text size and theme' }).click()
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Larger text' }).click()
  await page.getByText('Night', { exact: true }).click()
  await expect.poll(async () => (await look()).color).toBe('rgb(195, 204, 203)')
  expect((await look()).size).toBeCloseTo(size * 1.4, 0)
  await expect.poll(async () => Math.abs((await at(page)) - before)).toBeLessThan(0.05)

  await page.reload()
  await expect(place(page)).toBeEnabled()
  await expect(page.locator('main')).toHaveAttribute('data-theme', 'night')
  expect((await look()).size).toBeCloseTo(size * 1.4, 0)
})

test('blocks scripts and trackers inside a book', async ({ page }) => {
  const outside: string[] = []
  page.on('request', (r) => r.url().includes('tracker.invalid') && outside.push(r.url()))
  const extra = `<script>parent.document.title = 'HACKED'</script>
    <script src="evil.js"></script>
    <img alt="" src="missing.png" onerror="parent.document.title = 'HACKED'"/>
    <img alt="" src="https://tracker.invalid/pixel.png"/>`
  await addAndOpen(page, makeEpub({ extra, files: { 'evil.js': `parent.document.title = 'HACKED'` } }))
  await expect.poll(() => firstVisible(page)).toBe('Chapter 1')
  await page.waitForTimeout(500)
  await expect(page).toHaveTitle('The Lamp')
  // The browser may report a blocked request, but it must never get a response.
  const reached = await Promise.all(outside.map(() => page.evaluate(() => performance.getEntriesByName('https://tracker.invalid/pixel.png').length)))
  expect(reached.every((n) => n === 0)).toBe(true)
})

test('explains bad files and keeps the good ones', async ({ page }) => {
  await page.goto('/')
  const locked = makeEpub({
    title: 'Locked',
    files: {
      'META-INF/encryption.xml': `<encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container" xmlns:enc="http://www.w3.org/2001/04/xmlenc#"><enc:EncryptedData><enc:EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc"/><enc:CipherData><enc:CipherReference URI="c1.xhtml"/></enc:CipherData></enc:EncryptedData></encryption>`,
    },
  })
  await picker(page).setInputFiles([
    epub(Buffer.from('not a book'), 'broken.epub'),
    epub(locked, 'locked.epub'),
    { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-') },
    epub(makeEpub()),
  ])
  const alert = page.getByRole('alert')
  await expect(alert).toContainText('broken.epub: This file is damaged')
  await expect(alert).toContainText('locked.epub: This book is copy-protected')
  await expect(alert).toContainText('notes.pdf: Only EPUB')
  await expect(page.locator('.shelf li')).toHaveCount(1)
})

test('adding the same book twice keeps one copy and its place, and removing it clears both', async ({ page }) => {
  const file = makeEpub()
  await addAndOpen(page, file)
  await turnForward(page, 2)
  await page.getByRole('link', { name: 'Library' }).click()
  await picker(page).setInputFiles(epub(file, 'renamed.epub'))
  await expect(page.locator('.shelf li')).toHaveCount(1)
  await expect(page.locator('.card-foot')).toContainText('% read')

  await page.getByRole('button', { name: 'Remove The Lamp' }).click()
  await page.getByRole('button', { name: 'Keep book' }).click()
  await expect(page.locator('.shelf li')).toHaveCount(1)
  await page.getByRole('button', { name: 'Remove The Lamp' }).click()
  await page.getByRole('button', { name: 'Remove book' }).click()
  await expect(page.getByText('Your shelf is empty')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Your shelf is empty')).toBeVisible()
})

test('opens a missing book link with a clear message', async ({ page }) => {
  await page.goto('/#/read/nope')
  await expect(page.getByRole('alert')).toContainText('missing from this device')
  await page.getByRole('link', { name: 'Library' }).click()
  await expect(page.getByText('Your shelf is empty')).toBeVisible()
})
