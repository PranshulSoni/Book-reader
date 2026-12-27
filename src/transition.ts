/** The tapped cover grows into the open page, where the browser supports it. */
export const transition = { finished: Promise.resolve() as Promise<unknown> }

export function withTransition(update: () => void) {
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) return update()
  transition.finished = document.startViewTransition(update).finished.catch(() => {})
}
