// The meaning colours of the kit (board 색 > 뜻 색): one colour per meaning, everywhere. A part takes a tone and reads
// three tokens of tokens.css: the mark (bar, ribbon, dot), the ink (text, icon) and the pale ground.
// Tone names are the app's (src/lib uses them); the tokens are the board's (--in, --send, --out, …).
export type Tone = 'in' | 'out' | 'spend' | 'rest' | 'warn' | 'living' | 'saving' | 'invest' | 'bal'
export const TONES: readonly Tone[] = [
  'in',
  'out',
  'spend',
  'rest',
  'warn',
  'living',
  'saving',
  'invest',
  'bal',
]
/** The board's variable per tone: 보냄 = --send, 지출 = --out (= --c-spend), 생활·저축·투자 = --c-*, 잔액·없음 = --bal. */
const VAR: Record<Tone, string> = {
  in: 'in',
  out: 'send',
  spend: 'out',
  rest: 'rest',
  warn: 'warn',
  living: 'c-living',
  saving: 'c-save',
  invest: 'c-invest',
  bal: 'bal',
}
export const mark = (t: Tone) => `var(--${VAR[t]})`
export const ink = (t: Tone) => `var(--${VAR[t]}-ink)`
export const soft = (t: Tone) => `var(--${VAR[t]}-bg)`
/** The no-meaning colour (board 잔액 · 없음 row, c-none): a mark #A3ACA7, ink and ground as 잔액. */
export const NONE = { mark: 'var(--c-none)', ink: 'var(--c-none-ink)', soft: 'var(--c-none-bg)' }
