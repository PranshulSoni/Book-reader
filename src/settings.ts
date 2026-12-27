import literataItalic from '@fontsource-variable/literata/files/literata-latin-wght-italic.woff2?url'
import literata from '@fontsource-variable/literata/files/literata-latin-wght-normal.woff2?url'

export const themes = {
  paper: { label: 'Paper', page: '#fbfbf8', ink: '#1b2426', link: '#0c5f6b' },
  sepia: { label: 'Sepia', page: '#efe2c8', ink: '#3d2f1f', link: '#7a3b12' },
  night: { label: 'Night', page: '#12191b', ink: '#c3cccb', link: '#7cc3cf' },
} as const

export type ThemeName = keyof typeof themes
export interface Settings {
  theme: ThemeName
  size: number // percent
}

export const minSize = 70
export const maxSize = 200
const key = 'book-reader-settings'

export function loadSettings(): Settings {
  const fallback: Settings = {
    theme: matchMedia('(prefers-color-scheme: dark)').matches ? 'night' : 'paper',
    size: 100,
  }
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Settings>
    return {
      theme: saved.theme && saved.theme in themes ? saved.theme : fallback.theme,
      size: Math.min(maxSize, Math.max(minSize, Number(saved.size) || fallback.size)),
    }
  } catch {
    return fallback
  }
}

export const saveSettings = (settings: Settings) => localStorage.setItem(key, JSON.stringify(settings))

const absolute = (url: string) => new URL(url, location.href).href

/** Styles applied inside the book's own pages. */
export function pageStyles({ theme, size }: Settings): string {
  const { page, ink, link } = themes[theme]
  // Books often hard-code black text or white boxes, which are unreadable on dark or tinted pages.
  const recolour = theme === 'paper' ? '' : `
    body *:not(a, a *) { color: inherit !important; }
    body * { background-color: transparent !important; border-color: currentColor !important; }`
  // ponytail: scales the root size, so text a book fixes in px stays put. Rewrite px sizes if that shows up.
  return `
    @font-face { font-family: Literata; font-weight: 200 900; src: url("${absolute(literata)}"); }
    @font-face { font-family: Literata; font-weight: 200 900; font-style: italic; src: url("${absolute(literataItalic)}"); }
    html {
      --theme-bg-color: ${page};
      color-scheme: ${theme === 'night' ? 'dark' : 'light'};
      background: ${page}; color: ${ink};
      font-family: Literata, serif; font-size: ${size}%; line-height: 1.55;
      -webkit-text-size-adjust: none; text-size-adjust: none;
      -webkit-tap-highlight-color: transparent;
    }
    body { color: ${ink}; }
    /* iPhone only sends taps from elements that look clickable. */
    @media (hover: none) { html { cursor: pointer; } }
    a:any-link { color: ${link} !important; }
    p, li, blockquote, dd { hyphens: auto; -webkit-hyphens: auto; orphans: 2; widows: 2; }
    pre { white-space: pre-wrap !important; }${recolour}`
}
