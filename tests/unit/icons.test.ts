// spec 019 S-3: the icon set — the 39 names of 0.1.10-rc.1 stay, and the canvas kit's names are added.
//   pnpm test:unit
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { KIT_ICONS, OLD_ICONS, PICKER_ICONS } from '../../src/lib/icons'

const OLD = 'home subs spend income pay money events history pending dev account admin prev next settings security theme sliders chart check list logout search bell sun moon chev download panel living saving invest statements assistant more x plus sparkle undo'.split(' ')

test('every icon name of rc.1 is still drawn, with its own drawing', () => {
  assert.equal(OLD.length, 39)
  assert.deepEqual(Object.keys(OLD_ICONS).sort(), [...OLD].sort())
  for (const n of OLD) assert.match(OLD_ICONS[n]!, /^<(path|rect|circle)/, n)
})

test('the kit icons: picker (39), interface, kit 2 and the menu set; a kit name taken by an old one is k-<name>', () => {
  assert.equal(PICKER_ICONS.length, 39)
  for (const n of PICKER_ICONS) assert.ok(KIT_ICONS[n], n)
  for (const n of ['pencil', 'trash', 'chev-d', 'chev-l', 'chev-r', 'calendar', 'in', 'out', 'send', 'alert', 'info', 'help', 'copy', 'key', 'm-flow', 'm-home', 'm-fold', 'm-more']) assert.ok(KIT_ICONS[n], n)
  for (const n of ['k-home', 'k-check', 'k-next', 'k-x', 'k-plus']) assert.ok(KIT_ICONS[n], n)
  for (const n of Object.keys(KIT_ICONS)) assert.ok(!(n in OLD_ICONS), `${n} would hide an old drawing`)
  assert.equal(Object.keys(KIT_ICONS).length, 114)
})
