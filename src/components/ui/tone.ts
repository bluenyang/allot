// The meaning colours of the 0.1.10 kit (spec 019 S-1): one colour per meaning, everywhere. A part takes a
// tone name and reads the three tokens of src/style.css: mark (bar, ribbon, dot), -text (text, icon), -soft (pale ground).
export type Tone = 'in' | 'out' | 'spend' | 'rest' | 'warn' | 'living' | 'saving' | 'invest' | 'bal'
export const TONES: readonly Tone[] = ['in', 'out', 'spend', 'rest', 'warn', 'living', 'saving', 'invest', 'bal']
export const mark = (t: Tone) => `var(--${t})`
export const ink = (t: Tone) => `var(--${t}-text)`
export const soft = (t: Tone) => `var(--${t}-soft)`
/**
 * The steps of one meaning for the parts of a whole (review rc2-r1 F-5: the places 여유 is split into are all 여유, so
 * they are shades of its colour, never 저축 · 투자 · 생활): step 0 is the mark itself, each next one more of the card's
 * ground mixed in; after five it starts again.
 */
const STEPS = [100, 72, 52, 36, 24]
export const markStep = (t: Tone, i: number) => (i % STEPS.length === 0 ? mark(t) : `color-mix(in srgb, ${mark(t)} ${STEPS[i % STEPS.length]}%, var(--surface))`)
