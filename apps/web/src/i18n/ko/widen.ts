/** The shape of a language's messages: same keys, text values. */
export type Widen<T> = T extends string ? string : { -readonly [K in keyof T]: Widen<T[K]> }
