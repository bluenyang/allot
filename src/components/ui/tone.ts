// The meaning colours of the 0.1.10 kit (spec 019 S-1): one colour per meaning, everywhere. A part takes a
// tone name and reads the three tokens of src/style.css: mark (bar, ribbon, dot), -text (text, icon), -soft (pale ground).
export type Tone = 'in' | 'out' | 'spend' | 'rest' | 'warn' | 'living' | 'saving' | 'invest' | 'bal'
export const TONES: readonly Tone[] = ['in', 'out', 'spend', 'rest', 'warn', 'living', 'saving', 'invest', 'bal']
export const mark = (t: Tone) => `var(--${t})`
export const ink = (t: Tone) => `var(--${t}-text)`
export const soft = (t: Tone) => `var(--${t}-soft)`
