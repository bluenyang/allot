/** TRUSTED_ORIGINS: comma-separated origins (scheme://host[:port]); unset or empty = development behaviour. */
export function parseOrigins(raw: string | undefined): string[] | undefined {
  const list = (raw ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  if (!list.length) return undefined
  for (const o of list) {
    let u: URL
    try {
      u = new URL(o)
    } catch {
      throw new Error(`TRUSTED_ORIGINS: not a URL: ${o}`)
    }
    if (u.origin !== o.replace(/\/$/, ''))
      throw new Error(`TRUSTED_ORIGINS: give only scheme://host[:port], got ${o}`)
  }
  return list.map((o) => o.replace(/\/$/, ''))
}
