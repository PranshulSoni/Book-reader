import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from 'react'
import { BookObject } from './BookObject'
import { Marble, pairOf } from './marble'
import { canSendToWatch, sendToWatch } from './watch'
import { addBook, listBooks, removeBook, type LibraryBook } from './store'

const percent = (book: LibraryBook) => Math.round((book.progress?.fraction ?? 0) * 100)
const readLink = (book: LibraryBook) => `#/read/${encodeURIComponent(book.id)}`

const isFinished = (book: LibraryBook) => percent(book) >= 99
const filters = {
  All: () => true,
  Reading: (b: LibraryBook) => !!b.progress && !isFinished(b),
  Finished: isFinished,
  'Not started': (b: LibraryBook) => !b.progress,
}
type Filter = keyof typeof filters

const grow = (e: MouseEvent<HTMLElement>) => {
  e.currentTarget.querySelector<HTMLElement>('.book')?.style.setProperty('view-transition-name', 'open-book')
}

export function Library() {
  const [filter, setFilter] = useState<Filter>('All')
  const [books, setBooks] = useState<LibraryBook[]>()
  const [adding, setAdding] = useState(false)
  const [problems, setProblems] = useState<string[]>([])
  const [removing, setRemoving] = useState<LibraryBook>()
  const [sending, setSending] = useState('')
  const [notice, setNotice] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const confirm = useRef<HTMLDialogElement>(null)

  const refresh = () =>
    listBooks().then(setBooks, () => {
      setBooks([])
      setProblems(['Your library could not be opened. Close other Book Reader windows and reload.'])
    })

  async function send(book: LibraryBook) {
    setSending(book.id)
    setNotice('')
    try {
      setNotice(await sendToWatch(book))
    } catch (error) {
      setNotice(error instanceof Error ? error.message : String(error))
    }
    setSending('')
  }

  async function add(files: File[]) {
    if (!files.length) return
    setAdding(true)
    const failed: string[] = []
    for (const file of files) {
      try {
        await addBook(file)
      } catch (error) {
        const full = error instanceof DOMException && error.name === 'QuotaExceededError'
        const reason = full ? 'There is not enough free space on this device.' : (error as Error).message
        failed.push(`${file.name}: ${reason}`)
      }
    }
    setProblems(failed)
    await refresh()
    setAdding(false)
  }

  useEffect(() => {
    document.title = 'Book Reader'
    void refresh()
    const over = (e: DragEvent) => e.preventDefault()
    const drop = (e: DragEvent) => {
      e.preventDefault()
      void add([...(e.dataTransfer?.files ?? [])])
    }
    addEventListener('dragover', over)
    addEventListener('drop', drop)
    return () => {
      removeEventListener('dragover', over)
      removeEventListener('drop', drop)
    }
  }, [])

  if (!books) return null
  const current = books.find((b) => b.progress)
  const shown = books.filter(filters[filter])

  return (
    <main className="library">
      <header className="masthead">
        <h1><img src="/icon.svg" alt="" width="30" height="30" />Book Reader</h1>
        {books.length > 0 && (
          <button className="gold" disabled={adding} onClick={() => picker.current?.click()}>
            {adding ? 'Adding…' : 'Add books'}
          </button>
        )}
        <input
          ref={picker}
          type="file"
          accept=".epub,application/epub+zip"
          multiple
          hidden
          aria-label="Choose EPUB books"
          onChange={(e) => {
            void add([...(e.target.files ?? [])])
            e.target.value = '' // lets the same file be picked again
          }}
        />
      </header>

      {problems.length > 0 && (
        <div className="problems" role="alert">
          <ul>{problems.map((p) => <li key={p}>{p}</li>)}</ul>
          <button onClick={() => setProblems([])}>Dismiss</button>
        </div>
      )}

      {books.length === 0 && (
        <section className="scene empty">
          <Marble seed="welcome" width={1100} height={760} />
          <BookObject book={{ id: 'first', title: 'Your first book', author: '' }} />
          <div className="scene-text">
            <h2>Your shelf is empty</h2>
            <p>Add an EPUB from this device. It stays here and opens without internet.</p>
            <button className="gold" disabled={adding} onClick={() => picker.current?.click()}>
              {adding ? 'Adding…' : 'Add your first book'}
            </button>
          </div>
        </section>
      )}

      {current && (
        <a className="scene" href={readLink(current)} onClick={grow}>
          <Marble seed={current.id} hues={current.hues} width={1100} height={480} />
          <BookObject book={current} />
          <div className="scene-text">
            <h2>{current.title}</h2>
            <p>{current.author}</p>
            <div className="place">
              <span className="dial" style={{ '--at': `${percent(current)}%` } as CSSProperties}><b>{percent(current)}</b></span>
              <span>
                {percent(current)}% read{current.progress?.chapter && `, in “${current.progress.chapter}”`}
              </span>
            </div>
            <span className="gold">Continue reading</span>
          </div>
        </a>
      )}

      {books.length > 0 && (
        <section>
          <div className="shelf-head">
            <h2>All books</h2>
            {books.length > 3 && (
              <div className="filters" role="group" aria-label="Show">
                {(Object.keys(filters) as Filter[]).map((name) => (
                  <button key={name} aria-pressed={filter === name} onClick={() => setFilter(name)}>
                    {name} <span>{books.filter(filters[name]).length}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {shown.length === 0 && <p className="none">No books here yet.</p>}
          <ul className="shelf" data-watch={canSendToWatch()}>
            {shown.map((book, i) => (
              <li key={book.id} style={{ '--i': i, '--hue': pairOf(book.id, book.hues)[0] } as CSSProperties}>
                <a href={readLink(book)} onClick={grow}>
                  <span className="stand"><BookObject book={book} /></span>
                  <strong>{book.title}</strong>
                  <span className="author">{book.author}</span>
                </a>
                <div className="card-foot">
                  <span>{book.progress ? `${percent(book)}% read` : 'Not started'}</span>
                  <button
                    aria-label={`Remove ${book.title}`}
                    onClick={() => {
                      setRemoving(book)
                      confirm.current?.showModal()
                    }}
                  >
                    Remove
                  </button>
                </div>
                {canSendToWatch() && (
                  <button className="to-watch" disabled={!!sending} onClick={() => void send(book)}>
                    {sending === book.id ? 'Sending…' : 'Send to Watch'}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {notice && (
        <div className="notice" role="status">
          <p>{notice}</p>
          <button onClick={() => setNotice('')}>OK</button>
        </div>
      )}

      <dialog ref={confirm} className="confirm" aria-labelledby="remove-title">
        <h2 id="remove-title">Remove “{removing?.title}”?</h2>
        <p>This deletes the book and your place in it from this device. Your original file is not touched.</p>
        <form method="dialog">
          <button autoFocus>Keep book</button>
          <button
            className="danger"
            onClick={() => removing && void removeBook(removing.id).then(refresh)}
          >
            Remove book
          </button>
        </form>
      </dialog>
    </main>
  )
}
