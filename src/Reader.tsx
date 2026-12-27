import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { View, type Location, type TocItem } from 'foliate-js/view.js'
import { Marble } from './marble'
import { loadSettings, maxSize, minSize, pageStyles, saveSettings, themes, type ThemeName } from './settings'
import { transition } from './transition'
import { getInfo, getProgress, openBook, saveProgress, type BookInfo } from './store'

export function Reader({ id }: { id: string }) {
  const stage = useRef<HTMLDivElement>(null)
  const view = useRef<View>(null)
  const contents = useRef<HTMLDialogElement>(null)
  const appearance = useRef<HTMLDialogElement>(null)
  const [settings, setSettings] = useState(loadSettings)
  const latestSettings = useRef(settings)
  const [info, setInfo] = useState<BookInfo>()
  const [marks, setMarks] = useState<number[]>([])
  const [spread, setSpread] = useState(false)
  const [toc, setToc] = useState<TocItem[]>([])
  const [place, setPlace] = useState<Location>()
  const [dragging, setDragging] = useState<number>()
  const [bars, setBars] = useState(true)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)

  useEffect(() => {
    let closed = false
    let savedCfi = ''
    const element = document.createElement('foliate-view') as View

    function onKey(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return
      if ((e.target as Element | null)?.closest?.('button, input, a')) return
      if (e.key === 'ArrowLeft' || e.key === 'PageUp' || (e.key === ' ' && e.shiftKey)) void element.goLeft()
      else if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') void element.goRight()
      else return
      e.preventDefault()
    }

    // Tap the sides to turn the page and the middle to show or hide the controls.
    function onTap(x: number) {
      const box = element.getBoundingClientRect()
      const at = (x - box.left) / box.width
      if (at < 0.3) void element.goLeft()
      else if (at > 0.7) void element.goRight()
      else setBars((shown) => !shown)
    }

    // On the whole sheet, because the page's sides cannot be tapped while it unfolds.
    const paper = stage.current!.parentElement!
    const onPaper = (e: MouseEvent) => view.current && onTap(e.clientX)
    paper.addEventListener('click', onPaper)
    element.addEventListener('load', (e) => {
      const { doc } = (e as CustomEvent<{ doc: Document }>).detail
      doc.addEventListener('keydown', onKey)
      doc.addEventListener('click', (click) => {
        if ((click.target as Element).closest?.('a[href]') || doc.getSelection()?.type === 'Range') return
        const frame = doc.defaultView!.frameElement!.getBoundingClientRect()
        onTap(frame.left + click.clientX)
      })
    })
    element.addEventListener('external-link', (e) => {
      const { href_ } = (e as CustomEvent<{ href_: string }>).detail
      if (!/^(https?|mailto):/i.test(href_)) e.preventDefault()
    })
    element.addEventListener('relocate', (e) => {
      const location = (e as CustomEvent<Location>).detail
      if (closed) return
      setPlace(location)
      setSpread(element.renderer.columnCount === 2)
      if (location.cfi === savedCfi) return // opening a book is not progress
      savedCfi = location.cfi
      saveProgress(id, {
        cfi: location.cfi,
        fraction: location.fraction ?? 0,
        chapter: location.tocItem?.label?.trim() ?? '',
        updatedAt: Date.now(),
      }).catch(() => setError('Your place could not be saved. Check the free space on this device.'))
    })

    async function open() {
      const [book, info, progress] = await Promise.all([openBook(id), getInfo(id), getProgress(id)])
      if (closed) return
      setInfo(info)
      document.title = info?.title ?? 'Book Reader'
      stage.current!.append(element)
      await element.open(book)
      if (closed) return
      const { renderer } = element
      renderer.setAttribute('margin', '16px')
      renderer.setAttribute('gap', innerWidth < 640 ? '4%' : '8%')
      renderer.setAttribute('max-inline-size', '640px')
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) renderer.setAttribute('animated', '')
      renderer.setStyles?.(pageStyles(latestSettings.current))
      setToc(book.toc ?? [])
      setMarks(element.getSectionFractions())
      savedCfi = progress?.cfi ?? ''
      await element.init({ lastLocation: progress?.cfi, showTextStart: true })
      await transition.finished // taps are ignored while the cover grows into the page
      if (closed) return
      view.current = element
      setReady(true)
    }

    open().catch((e: Error) => !closed && setError(e.message || 'This book could not be opened.'))
    addEventListener('keydown', onKey)
    return () => {
      closed = true
      removeEventListener('keydown', onKey)
      paper.removeEventListener('click', onPaper)
      view.current = null
      try {
        element.close()
      } catch {
        // foliate throws when closed before a page has loaded
      }
      element.book?.destroy?.()
      element.remove()
    }
  }, [id])

  useEffect(() => {
    latestSettings.current = settings
    saveSettings(settings)
    view.current?.renderer.setStyles?.(pageStyles(settings))
  }, [settings])

  const resize = (by: number) =>
    setSettings((s) => ({ ...s, size: Math.min(maxSize, Math.max(minSize, s.size + by)) }))
  const jump = (fraction: number) => void view.current?.goToFraction(fraction).finally(() => setDragging(undefined))

  const title = info?.title ?? ''
  const theme = themes[settings.theme]
  const fraction = dragging ?? place?.fraction ?? 0
  const chapter = place?.tocItem?.label?.trim()

  return (
    <main
      className="reader"
      data-theme={settings.theme}
      style={{ '--page': theme.page, '--ink': theme.ink, '--link': theme.link } as CSSProperties}
    >
      <Marble seed={id} hues={info?.hues} width={900} height={600} />
      <header className="bar" inert={!bars && !error}>
        <a href="#/"><Arrow d="M15 5l-7 7 7 7" />Library</a>
        <h1>{title}</h1>
        <button disabled={!toc.length} onClick={() => contents.current?.showModal()}>Contents</button>
        <button aria-label="Text size and theme" onClick={() => appearance.current?.showModal()}>Aa</button>
      </header>

      <div className="sheet-of-paper" data-ready={ready} data-spread={spread}>
        <div className="stage" ref={stage} />
        {!ready && !error && <p className="opening" role="status">Opening {title || 'your book'}…</p>}
        {error && <p className="reader-error" role="alert">{error}</p>}
      </div>

      <footer className="bar" inert={!bars}>
        <button aria-label="Previous page" onClick={() => void view.current?.goLeft()}><Arrow d="M15 5l-7 7 7 7" /></button>
        <div className="position">
          <div className="marks" aria-hidden="true">
            {marks.map((at) => <i key={at} style={{ left: `${at * 100}%` }} />)}
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.001}
            value={fraction}
            disabled={!ready}
            aria-label="Place in book"
            aria-valuetext={`${Math.round(fraction * 100)}%`}
            style={{ '--at': `${fraction * 100}%` } as CSSProperties}
            onChange={(e) => setDragging(Number(e.target.value))}
            onPointerUp={(e) => jump(Number(e.currentTarget.value))}
            onKeyUp={(e) => jump(Number(e.currentTarget.value))}
          />
          <p><span>{chapter}</span><span>{Math.round(fraction * 100)}%</span></p>
        </div>
        <button aria-label="Next page" onClick={() => void view.current?.goRight()}><Arrow d="M9 5l7 7-7 7" /></button>
      </footer>

      <dialog ref={contents} className="sheet" aria-labelledby="contents-title" onClick={closeOnBackdrop}>
        <form method="dialog"><h2 id="contents-title">Contents</h2><button>Close</button></form>
        <Toc
          items={toc}
          current={place?.tocItem?.href}
          onPick={(href) => {
            contents.current?.close()
            void view.current?.goTo(href)
          }}
        />
      </dialog>

      <dialog ref={appearance} className="sheet small" aria-labelledby="appearance-title" onClick={closeOnBackdrop}>
        <form method="dialog"><h2 id="appearance-title">Appearance</h2><button>Close</button></form>
        <div className="sizes" role="group" aria-label="Text size">
          <button aria-label="Smaller text" disabled={settings.size <= minSize} onClick={() => resize(-10)}>A−</button>
          <output>{settings.size}%</output>
          <button aria-label="Larger text" disabled={settings.size >= maxSize} onClick={() => resize(10)}>A+</button>
        </div>
        <fieldset className="themes">
          <legend>Page colour</legend>
          {(Object.keys(themes) as ThemeName[]).map((name) => (
            <label key={name} style={{ background: themes[name].page, color: themes[name].ink }}>
              <input
                type="radio"
                name="theme"
                checked={settings.theme === name}
                onChange={() => setSettings((s) => ({ ...s, theme: name }))}
              />
              <b aria-hidden="true">Aa</b>
              <span>{themes[name].label}</span>
            </label>
          ))}
        </fieldset>
      </dialog>
    </main>
  )
}

const Arrow = ({ d }: { d: string }) => (
  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
    <path d={d} />
  </svg>
)

function closeOnBackdrop(e: React.MouseEvent<HTMLDialogElement>) {
  if (e.target === e.currentTarget) e.currentTarget.close()
}

function Toc({ items, current, onPick }: { items: TocItem[]; current?: string; onPick(href: string): void }) {
  return (
    <ol className="toc">
      {items.map((item, i) => (
        <li key={i}>
          <button
            disabled={!item.href}
            aria-current={item.href && item.href === current ? 'location' : undefined}
            onClick={() => item.href && onPick(item.href)}
          >
            {item.label?.trim() || 'Untitled'}
          </button>
          {item.subitems?.length ? <Toc items={item.subitems} current={current} onPick={onPick} /> : null}
        </li>
      ))}
    </ol>
  )
}
