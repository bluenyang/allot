// 로그인한 기기 (spec 022, 설정 › 로그인·보안): the system and the browser a session's user agent names, for the list of
// the user's own sessions. Only the user agent: no address, no place. Pure (no DOM); an agent it cannot read gives
// nulls and the screen says "알 수 없는 기기".

export interface Device {
  os: string | null
  browser: string | null
}

const OS: readonly (readonly [RegExp, string])[] = [
  [/iPhone|iPod/, 'iPhone'],
  [/iPad/, 'iPad'],
  [/Android/, 'Android'],
  [/CrOS/, 'ChromeOS'],
  [/Windows/, 'Windows'],
  [/Mac OS X|Macintosh/, 'macOS'],
  [/Linux/, 'Linux'],
]
// Order matters: Edge and Opera also say Chrome, Chrome also says Safari, the iOS browsers say Safari.
const BROWSER: readonly (readonly [RegExp, string])[] = [
  [/Edg(e|A|iOS)?\//, 'Edge'],
  [/OPR\/|Opera/, 'Opera'],
  [/SamsungBrowser\//, 'Samsung Internet'],
  [/Firefox\/|FxiOS\//, 'Firefox'],
  [/Chrome\/|CriOS\//, 'Chrome'],
  [/Safari\//, 'Safari'],
  [/curl\//, 'curl'],
]

/** The system and browser of a user agent string; null where it names none we know. */
export function deviceOf(ua: string | null | undefined): Device {
  const s = ua ?? ''
  const os = OS.find(([re]) => re.test(s))?.[1] ?? null
  const browser = BROWSER.find(([re]) => re.test(s))?.[1] ?? null
  return { os, browser }
}
