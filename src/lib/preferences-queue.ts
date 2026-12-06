// One line for every save of the preferences (spec 010 A-21): `PUT /api/preferences` replaces the whole object, so a save
// started while another is on its way would carry the old values of what the first changed. Each save waits for the one
// before it and reads the preferences when it runs, after the earlier answer is in (설정 일반's language and zone, and the
// theme from the shell's switch and 설정 › 테마, share it).
let queue: Promise<unknown> = Promise.resolve()

/** Run `run` after every earlier preferences save has finished; its own failure does not hold up the next. */
export function inPreferencesQueue<T>(run: () => Promise<T>): Promise<T> {
  const next = queue.then(run, run)
  queue = next.catch(() => undefined)
  return next
}
