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

/**
 * The same meanings as Tailwind classes (theme.css): one name per meaning, written out in full so the class scanner
 * finds them. `ink` = text and icon, `soft` = the pale ground, `mark` = a bar / dot / ribbon fill, `markText` and
 * `border` = the mark colour as text or border colour.
 */
export interface ToneClasses {
  ink: string
  soft: string
  mark: string
  markText: string
  border: string
  /** the pale ground with its ink: a round icon, a pill */
  chip: string
}
export const TONE_CLASS: Record<Tone, ToneClasses> = {
  in: {
    ink: 'text-income-ink',
    soft: 'bg-income-soft',
    mark: 'bg-income',
    markText: 'text-income',
    border: 'border-income',
    chip: 'bg-income-soft text-income-ink',
  },
  out: {
    ink: 'text-send-ink',
    soft: 'bg-send-soft',
    mark: 'bg-send',
    markText: 'text-send',
    border: 'border-send',
    chip: 'bg-send-soft text-send-ink',
  },
  spend: {
    ink: 'text-spend-ink',
    soft: 'bg-spend-soft',
    mark: 'bg-spend',
    markText: 'text-spend',
    border: 'border-spend',
    chip: 'bg-spend-soft text-spend-ink',
  },
  rest: {
    ink: 'text-rest-ink',
    soft: 'bg-rest-soft',
    mark: 'bg-rest',
    markText: 'text-rest',
    border: 'border-rest',
    chip: 'bg-rest-soft text-rest-ink',
  },
  warn: {
    ink: 'text-warn-ink',
    soft: 'bg-warn-soft',
    mark: 'bg-warn',
    markText: 'text-warn',
    border: 'border-warn',
    chip: 'bg-warn-soft text-warn-ink',
  },
  living: {
    ink: 'text-living-ink',
    soft: 'bg-living-soft',
    mark: 'bg-living',
    markText: 'text-living',
    border: 'border-living',
    chip: 'bg-living-soft text-living-ink',
  },
  saving: {
    ink: 'text-saving-ink',
    soft: 'bg-saving-soft',
    mark: 'bg-saving',
    markText: 'text-saving',
    border: 'border-saving',
    chip: 'bg-saving-soft text-saving-ink',
  },
  invest: {
    ink: 'text-invest-ink',
    soft: 'bg-invest-soft',
    mark: 'bg-invest',
    markText: 'text-invest',
    border: 'border-invest',
    chip: 'bg-invest-soft text-invest-ink',
  },
  bal: {
    ink: 'text-bal-ink',
    soft: 'bg-bal-soft',
    mark: 'bg-bal',
    markText: 'text-bal',
    border: 'border-bal',
    chip: 'bg-bal-soft text-bal-ink',
  },
}
/** The no-meaning tone (`none`), and the brand, as classes. */
export const NONE_CLASS: ToneClasses = {
  ink: 'text-neutral-ink',
  soft: 'bg-neutral-soft',
  mark: 'bg-neutral',
  markText: 'text-neutral',
  border: 'border-neutral',
  chip: 'bg-neutral-soft text-neutral-ink',
}
export const BRAND_CLASS: ToneClasses = {
  ink: 'text-brand',
  soft: 'bg-brand-soft',
  mark: 'bg-brand',
  markText: 'text-brand',
  border: 'border-brand',
  chip: 'bg-brand-soft text-brand',
}
