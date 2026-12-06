export const KINDS = ['general', 'inst', 'subs'] as const
export type Kind = (typeof KINDS)[number]
