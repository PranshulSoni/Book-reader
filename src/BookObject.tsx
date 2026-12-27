import { Marble } from './marble'
import type { LibraryBook } from './store'

/** A solid book: cover, page edges and a ribbon that hangs lower the further you have read. */
export function BookObject({ book }: { book: Pick<LibraryBook, 'id' | 'title' | 'author' | 'cover' | 'hues' | 'progress'> }) {
  return (
    <span className="book" aria-hidden="true">
      <span className="book-body">
        <span className="book-pages" />
        <span className="book-front">
          {book.cover ? (
            <img src={book.cover} alt="" />
          ) : (
            <span className="bound">
              <Marble seed={book.id} hues={book.hues} width={240} height={360} />
              <span className="plate"><b>{book.title}</b>{book.author && <small>{book.author}</small>}</span>
            </span>
          )}
          {book.progress && <i className="ribbon" style={{ height: `${14 + book.progress.fraction * 78}%` }} />}
        </span>
      </span>
    </span>
  )
}
