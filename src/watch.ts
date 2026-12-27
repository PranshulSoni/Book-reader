import type { Book, TocItem } from 'foliate-js/view.js'
import { getProgress, openBook, type BookInfo } from './store'

// The Watch cannot show web pages, so the iPhone sends it plain text in wrist-sized pieces.

export interface WatchBook {
  id: string
  title: string
  author: string
  cover?: string
  chapters: { title: string; start: number }[]
  chunks: { t: string; h?: true }[] // h marks a heading
  start: number // the piece you had reached on this device
}

interface NativeHandler {
  postMessage(message: string): Promise<string>
}

/** Only exists inside the iPhone app. */
const watch = () =>
  (window as { webkit?: { messageHandlers?: { watch?: NativeHandler } } }).webkit?.messageHandlers?.watch

export const canSendToWatch = () => !!watch()

export async function sendToWatch(info: BookInfo): Promise<string> {
  const [book, progress] = await Promise.all([openBook(info.id), getProgress(info.id)])
  try {
    const { id, title, author, cover } = info
    return await watch()!.postMessage(JSON.stringify({ id, title, author, cover, ...(await textFor(book, progress?.cfi)) }))
  } finally {
    book.destroy?.()
  }
}

const blocks = 'p,h1,h2,h3,h4,h5,h6,li,dt,dd,td,th,blockquote,pre,figcaption,div,section,article,aside,body'

export async function textFor(book: Book, cfi?: string): Promise<Pick<WatchBook, 'chapters' | 'chunks' | 'start'>> {
  const chunks: WatchBook['chunks'] = []
  const chapters: WatchBook['chapters'] = []
  const titles = chapterTitles(book)
  const saved = cfi ? book.resolveCFI?.(cfi) : undefined
  let start = 0

  for (const [index, section] of book.sections.entries()) {
    if (section.linear === 'no') continue
    const first = chunks.length
    const doc = await section.createDocument()
    const target = saved?.index === index ? place(saved.anchor(doc)) : undefined
    if (saved?.index === index) start = first

    let block: Element | null = null
    let text = ''
    const flush = () => {
      const h = block?.closest('h1,h2,h3,h4,h5,h6') ? true : undefined
      for (const t of split(text)) chunks.push(h ? { t, h } : { t })
      text = ''
    }
    const walker = doc.createTreeWalker(doc.body ?? doc.documentElement, NodeFilter.SHOW_TEXT)
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.parentElement?.closest('script,style,rt,rp,template')) continue
      const parent = node.parentElement?.closest(blocks) ?? null
      if (parent !== block) {
        flush()
        block = parent
      }
      if (target && (node === target || node.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING)) {
        start = chunks.length
      }
      text += node.nodeValue
    }
    flush()
    const title = titles.get(index)
    if (title && chunks.length > first) chapters.push({ title, start: first })
  }
  return { chapters, chunks, start: Math.min(start, Math.max(0, chunks.length - 1)) }
}

function place(anchor: Range | Element | number | null): Node | undefined {
  if (!anchor || typeof anchor === 'number') return
  if (!('startContainer' in anchor)) return anchor
  const { startContainer: node, startOffset } = anchor
  return node.childNodes[startOffset] ?? node
}

function chapterTitles(book: Book): Map<number, string> {
  const titles = new Map<number, string>()
  const visit = (items?: TocItem[] | null) => {
    for (const { label, href, subitems } of items ?? []) {
      const index = href ? book.resolveHref?.(href)?.index : undefined
      if (index !== undefined && label?.trim() && !titles.has(index)) titles.set(index, label.trim())
      visit(subitems)
    }
  }
  visit(book.toc)
  return titles
}

/** Splits a paragraph at sentence ends into pieces of about one Watch screen. */
export function split(paragraph: string, size = 200): string[] {
  const clean = paragraph.replace(/\s+/g, ' ').trim()
  const pieces: string[] = []
  let piece = ''
  const add = (part: string) => {
    if (piece && piece.length + part.length > size) {
      pieces.push(piece.trim())
      piece = ''
    }
    piece += part
  }
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(clean)) {
    if (segment.length <= size * 1.5) add(segment)
    else for (const word of segment.match(/\S+\s*/g) ?? []) add(word)
  }
  if (piece.trim()) pieces.push(piece.trim())
  return pieces
}
