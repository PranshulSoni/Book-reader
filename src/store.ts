import { createStore, del, entries, get, set } from 'idb-keyval'
import { huesOf } from './marble'
import { makeBook, type Book, type Contributor, type LanguageMap } from 'foliate-js/view.js'

export interface BookInfo {
  id: string
  title: string
  author: string
  cover?: string // small image as a data URL
  hues?: number[] // strongest cover colours, used to decorate the app
  addedAt: number
}

export interface Progress {
  cfi: string // exact text position, so it survives font and screen changes
  fraction: number
  chapter: string
  updatedAt: number
}

export interface LibraryBook extends BookInfo {
  progress?: Progress
}

const books = createStore('book-reader-books', 'books')
const files = createStore('book-reader-files', 'files')
const progress = createStore('book-reader-progress', 'progress')

export async function listBooks(): Promise<LibraryBook[]> {
  const [infos, positions] = await Promise.all([
    entries<string, BookInfo>(books),
    entries<string, Progress>(progress),
  ])
  const byId = new Map(positions)
  const lastUsed = (b: LibraryBook) => Math.max(b.addedAt, b.progress?.updatedAt ?? 0)
  return infos
    .map(([id, info]) => ({ ...info, progress: byId.get(id) }))
    .sort((a, b) => lastUsed(b) - lastUsed(a))
}

export const getInfo = (id: string) => get<BookInfo>(id, books)
export const getProgress = (id: string) => get<Progress>(id, progress)
export const saveProgress = (id: string, value: Progress) => set(id, value, progress)

export async function openBook(id: string): Promise<Book> {
  const data = await get<ArrayBuffer>(id, files)
  if (!data) throw new Error('This book is missing from this device. Add the EPUB again.')
  return makeBook(new File([data], 'book.epub'))
}

/** Adds an EPUB. Adding the same file again keeps your place. */
export async function addBook(file: File): Promise<void> {
  if (!/\.epub$/i.test(file.name)) throw new Error('Only EPUB books work for now.')
  const data = await file.arrayBuffer()
  const id = await fingerprint(file, data)
  if (await getInfo(id)) return

  let book: Book
  try {
    book = await makeBook(new File([data], 'book.epub'))
  } catch {
    throw new Error('This file is damaged or is not a real EPUB.')
  }
  if (await isProtected(book)) throw new Error('This book is copy-protected, so it cannot be opened here.')

  const info: BookInfo = {
    id,
    title: text(book.metadata?.title) || file.name.replace(/\.epub$/i, ''),
    author: authors(book.metadata?.author),
    ...(await coverImage(book)),
    addedAt: Date.now(),
  }
  book.destroy?.()
  // File first: a book only shows in the library once its contents are safely saved.
  await set(id, data, files)
  await set(id, info, books)
  // Ask the browser not to clear books when space runs low.
  void navigator.storage?.persist?.().catch(() => false)
}

export async function removeBook(id: string): Promise<void> {
  await del(id, books)
  await Promise.all([del(id, files), del(id, progress)])
}

async function fingerprint(file: File, data: ArrayBuffer): Promise<string> {
  // Only available on secure pages.
  if (!crypto.subtle) return `${file.size}-${file.name}`
  const hash = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
}

async function isProtected(book: Book): Promise<boolean> {
  // Font scrambling also uses encryption.xml, but only real copy protection uses AES.
  const xml = await book.loadText?.('META-INF/encryption.xml')
  return /xmlenc#aes/i.test(xml ?? '')
}

const text = (value?: LanguageMap): string =>
  !value ? '' : typeof value === 'string' ? value : (Object.values(value)[0] ?? '')

function authors(value?: Contributor | Contributor[]): string {
  return [value ?? []]
    .flat()
    .map((c) => (typeof c === 'object' && 'name' in c ? text(c.name as LanguageMap) : text(c as LanguageMap)))
    .filter(Boolean)
    .join(', ')
}

async function coverImage(book: Book): Promise<Pick<BookInfo, 'cover' | 'hues'>> {
  try {
    const blob = await book.getCover?.()
    if (!blob) return {}
    const image = await createImageBitmap(blob)
    const scale = Math.min(1, 480 / image.width)
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(image.width * scale)
    canvas.height = Math.round(image.height * scale)
    const context = canvas.getContext('2d')!
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
    return { cover: canvas.toDataURL('image/jpeg', 0.85), hues: huesOf(data) }
  } catch {
    return {} // a missing or odd cover should never block a book
  }
}
