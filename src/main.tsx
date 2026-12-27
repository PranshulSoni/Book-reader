import '@fontsource-variable/bodoni-moda/opsz-italic.css'
import '@fontsource-variable/bodoni-moda/opsz.css'
import '@fontsource-variable/bricolage-grotesque/index.css'
import '@fontsource-variable/literata/index.css'
import './style.css'
import { useSyncExternalStore } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { Library } from './Library'
import { Reader } from './Reader'
import { withTransition } from './transition'

// The address holds the open book, so a restart or refresh returns to the same page.
const subscribe = (notify: () => void) => {
  // Only when opening. Animating while a book closes once crashed Safari's engine.
  const change = () => (location.hash.startsWith('#/read/') ? withTransition(() => flushSync(notify)) : notify())
  addEventListener('hashchange', change)
  return () => removeEventListener('hashchange', change)
}

function App() {
  const hash = useSyncExternalStore(subscribe, () => location.hash)
  const id = hash.match(/^#\/read\/(.+)$/)?.[1]
  return id ? <Reader key={id} id={decodeURIComponent(id)} /> : <Library />
}

createRoot(document.getElementById('root')!).render(<App />)
