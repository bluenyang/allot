// spec 022 (설정 › 로그인·보안 › 로그인한 기기): a session's user agent read as its system and browser. No database.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { deviceOf } from '../../src/lib/user-agent'

test('the common desktop and phone browsers', () => {
  assert.deepEqual(deviceOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15'), { os: 'macOS', browser: 'Safari' })
  assert.deepEqual(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36'), { os: 'Windows', browser: 'Chrome' })
  assert.deepEqual(deviceOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36 Edg/124.0'), { os: 'Windows', browser: 'Edge' })
  assert.deepEqual(deviceOf('Mozilla/5.0 (X11; Linux x86_64; rv:126.0) Gecko/20100101 Firefox/126.0'), { os: 'Linux', browser: 'Firefox' })
  assert.deepEqual(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1'), { os: 'iPhone', browser: 'Safari' })
  assert.deepEqual(deviceOf('Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/124.0 Mobile/15E148 Safari/604.1'), { os: 'iPhone', browser: 'Chrome' })
  assert.deepEqual(deviceOf('Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0 Mobile Safari/537.36'), { os: 'Android', browser: 'Samsung Internet' })
})

test('an agent it cannot read gives nulls', () => {
  assert.deepEqual(deviceOf(null), { os: null, browser: null })
  assert.deepEqual(deviceOf(''), { os: null, browser: null })
  assert.deepEqual(deviceOf('something/1.0'), { os: null, browser: null })
  assert.deepEqual(deviceOf('curl/8.5.0'), { os: null, browser: 'curl' })
})
