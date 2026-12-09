// The meaning colours of the kit (board 색 > 뜻 색): one colour per meaning, everywhere. A part takes a tone and reads
// three tokens of tokens.css: the mark (bar, ribbon, dot), the ink (text, icon) and the pale ground.
// Tone names are the app's (src/lib uses them); the tokens are the board's (--in, --send, --out, …).
export type Tone =
  | 'in'
  | 'out'
  | 'spend'
  | 'rest'
  | 'keep'
  | 'warn'
  | 'living'
  | 'saving'
  | 'invest'
  | 'bal'
export const TONES: readonly Tone[] = [
  'in',
  'out',
  'spend',
  'rest',
  'keep',
  'warn',
  'living',
  'saving',
  'invest',
  'bal',
]
/**
 * The meanings as Tailwind classes (styles/tailwind.css): one name per meaning, written out in full so the class scanner
 * finds them. A colour handed to a part is one of these classes, never a CSS colour. `ink` = text and icon, `soft` = the pale ground, `mark` = a bar / dot / ribbon fill, `markText` and
 * `border` = the mark colour as text or border colour.
 */
export interface ToneClasses {
  ink: string
  soft: string
  mark: string
  markText: string
  border: string
  fill: string
  stroke: string
  /** the pale ground with its ink: a round icon, a pill */
  chip: string
}
export const TONE_CLASS: Record<Tone, ToneClasses> = {
  in: {
    ink: 'text-income-ink',
    soft: 'bg-income-soft',
    mark: 'bg-income',
    markText: 'text-income',
    fill: 'fill-income',
    stroke: 'stroke-income',
    border: 'border-income',
    chip: 'bg-income-soft text-income-ink',
  },
  out: {
    ink: 'text-send-ink',
    soft: 'bg-send-soft',
    mark: 'bg-send',
    markText: 'text-send',
    fill: 'fill-send',
    stroke: 'stroke-send',
    border: 'border-send',
    chip: 'bg-send-soft text-send-ink',
  },
  spend: {
    ink: 'text-spend-ink',
    soft: 'bg-spend-soft',
    mark: 'bg-spend',
    markText: 'text-spend',
    fill: 'fill-spend',
    stroke: 'stroke-spend',
    border: 'border-spend',
    chip: 'bg-spend-soft text-spend-ink',
  },
  rest: {
    ink: 'text-rest-ink',
    soft: 'bg-rest-soft',
    mark: 'bg-rest',
    markText: 'text-rest',
    fill: 'fill-rest',
    stroke: 'stroke-rest',
    border: 'border-rest',
    chip: 'bg-rest-soft text-rest-ink',
  },
  keep: {
    ink: 'text-keep-ink',
    soft: 'bg-keep-soft',
    mark: 'bg-keep',
    markText: 'text-keep',
    fill: 'fill-keep',
    stroke: 'stroke-keep',
    border: 'border-keep',
    chip: 'bg-keep-soft text-keep-ink',
  },
  warn: {
    ink: 'text-warn-ink',
    soft: 'bg-warn-soft',
    mark: 'bg-warn',
    markText: 'text-warn',
    fill: 'fill-warn',
    stroke: 'stroke-warn',
    border: 'border-warn',
    chip: 'bg-warn-soft text-warn-ink',
  },
  living: {
    ink: 'text-living-ink',
    soft: 'bg-living-soft',
    mark: 'bg-living',
    markText: 'text-living',
    fill: 'fill-living',
    stroke: 'stroke-living',
    border: 'border-living',
    chip: 'bg-living-soft text-living-ink',
  },
  saving: {
    ink: 'text-saving-ink',
    soft: 'bg-saving-soft',
    mark: 'bg-saving',
    markText: 'text-saving',
    fill: 'fill-saving',
    stroke: 'stroke-saving',
    border: 'border-saving',
    chip: 'bg-saving-soft text-saving-ink',
  },
  invest: {
    ink: 'text-invest-ink',
    soft: 'bg-invest-soft',
    mark: 'bg-invest',
    markText: 'text-invest',
    fill: 'fill-invest',
    stroke: 'stroke-invest',
    border: 'border-invest',
    chip: 'bg-invest-soft text-invest-ink',
  },
  bal: {
    ink: 'text-bal-ink',
    soft: 'bg-bal-soft',
    mark: 'bg-bal',
    markText: 'text-bal',
    fill: 'fill-bal',
    stroke: 'stroke-bal',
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
  fill: 'fill-neutral',
  stroke: 'stroke-neutral',
  border: 'border-neutral',
  chip: 'bg-neutral-soft text-neutral-ink',
}
export const BRAND_CLASS: ToneClasses = {
  ink: 'text-brand',
  soft: 'bg-brand-soft',
  mark: 'bg-brand',
  markText: 'text-brand',
  fill: 'fill-brand',
  stroke: 'stroke-brand',
  border: 'border-brand',
  chip: 'bg-brand-soft text-brand',
}

export const ink = (t: Tone) => TONE_CLASS[t].ink
export const mark = (t: Tone) => TONE_CLASS[t].mark
export const soft = (t: Tone) => TONE_CLASS[t].soft
export const markText = (t: Tone) => TONE_CLASS[t].markText
export const border = (t: Tone) => TONE_CLASS[t].border
/** The no-meaning colour (board 잔액 · 없음 row, c-none), as classes: see NONE_CLASS. */
export const NONE = NONE_CLASS
/** The other forms of a mark class (`bg-income` -> `border-income`, `fill-income`): for a part that gets the bar's colour and draws it as a line or a drawing. */
const BY_MARK: Record<string, ToneClasses> = {}
for (const c of [...TONES.map((t) => TONE_CLASS[t]), NONE_CLASS, BRAND_CLASS]) BY_MARK[c.mark] = c
export const asBorder = (markClass: string) => BY_MARK[markClass]?.border ?? ''
export const asFill = (markClass: string) => BY_MARK[markClass]?.fill ?? ''
export const asText = (markClass: string) => BY_MARK[markClass]?.markText ?? ''
export const asStroke = (markClass: string) => BY_MARK[markClass]?.stroke ?? ''

/** What a part's colour prop takes: a meaning, the brand, or no meaning (`none`; `none-ink` is the deeper grey of its ink). */
export type Hue = Tone | 'brand' | 'none' | 'none-ink'
export const HUE: Record<Hue, ToneClasses> = {
  ...TONE_CLASS,
  brand: BRAND_CLASS,
  none: NONE_CLASS,
  'none-ink': {
    ...NONE_CLASS,
    mark: 'bg-neutral-ink',
    markText: 'text-neutral-ink',
    border: 'border-neutral-ink',
    fill: 'fill-neutral-ink',
    stroke: 'stroke-neutral-ink',
  },
}
