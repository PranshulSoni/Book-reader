// foliate-js ships no types. Only what we use is declared.
declare module 'foliate-js/view.js' {
  export type LanguageMap = string | Record<string, string>
  export type Contributor = LanguageMap | { name?: LanguageMap }
  export interface TocItem {
    label?: string
    href?: string
    subitems?: TocItem[] | null
  }
  export interface Book {
    metadata?: { title?: LanguageMap; author?: Contributor | Contributor[] }
    sections: { linear?: string; createDocument(): Promise<Document> }[]
    toc?: TocItem[] | null
    resolveCFI?(cfi: string): { index: number; anchor(doc: Document): Range | Element | null }
    resolveHref?(href: string): { index: number } | null
    getCover?(): Promise<Blob | null>
    loadText?(path: string): Promise<string | null> | null
    destroy?(): void
  }
  export interface Location {
    cfi: string
    fraction?: number
    tocItem?: TocItem | null
  }
  export class View extends HTMLElement {
    book: Book
    renderer: HTMLElement & { setStyles?(css: string): void; columnCount?: number }
    open(book: Book): Promise<void>
    init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>
    goTo(target: string): Promise<unknown>
    getSectionFractions(): number[]
    goToFraction(fraction: number): Promise<void>
    goLeft(): Promise<void>
    goRight(): Promise<void>
    close(): void
  }
  export function makeBook(file: File): Promise<Book>
}
