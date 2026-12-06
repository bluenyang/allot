import { t } from '../../i18n'
import { ApiError, api } from '../api'
import { createSessionGuard, type Scope } from '../session-guard'
import { type State, status, store } from './state'

// The state belongs to the signed-in session. `newSession` (called when the session changes) kills every
// load and save that started before it (src/lib/session-guard.ts): a stale answer, error or recovery
// reload never reaches the next account's store. Every write after an await goes through a scope.
export const guard = createSessionGuard()
export const newSession = () => guard.next()
/** The current session, noted when a screen's save starts: a save that runs several requests checks it before each one (spec 010 A-20). */
export const sessionScope = (): Scope => guard.begin()

export async function loadState() {
  const s = guard.begin()
  s.ifCurrent(() => {
    status.loading = true
  })
  try {
    const next = await api<State>('GET', '/api/state')
    s.ifCurrent(() => {
      Object.assign(store, next)
      status.loaded = true
      status.error = ''
    })
  } catch (e) {
    s.ifCurrent(() => {
      status.error = message(e)
    })
  } finally {
    s.ifCurrent(() => {
      status.loading = false
    })
  }
}

const message = (e: unknown) => (e instanceof ApiError ? e.message : t('api.offline'))

/** Run a save; on failure show the error and reload, so the screen never shows unsaved values. The writes go through `s`. */
export async function save<T>(run: (s: Scope) => Promise<T>): Promise<T> {
  const s = guard.begin()
  try {
    const r = await run(s)
    s.ifCurrent(() => {
      status.error = ''
    })
    return r
  } catch (e) {
    if (s.alive()) {
      const msg = message(e)
      await loadState() // put the saved values back on screen…
      s.ifCurrent(() => {
        status.error = msg
      }) // …and keep saying why the change did not stick
    }
    throw e
  }
}
