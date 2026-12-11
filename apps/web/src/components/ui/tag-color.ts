// The tag colours of an account or an outgo card on the flow map (spec 027 R-3, D-3): not meaning colours — only a
// card's icon tile and its top edge. Every class written out in full so the Tailwind scanner finds it.
import type { TagColor } from '@allot/core/data/types'

export const TAG_CLASS: Record<TagColor, { tile: string; edge: string; swatch: string }> = {
  rose: { tile: 'bg-tag-rose-soft text-tag-rose', edge: 'bg-tag-rose', swatch: 'bg-tag-rose' },
  plum: { tile: 'bg-tag-plum-soft text-tag-plum', edge: 'bg-tag-plum', swatch: 'bg-tag-plum' },
  sky: { tile: 'bg-tag-sky-soft text-tag-sky', edge: 'bg-tag-sky', swatch: 'bg-tag-sky' },
  lime: { tile: 'bg-tag-lime-soft text-tag-lime', edge: 'bg-tag-lime', swatch: 'bg-tag-lime' },
  yellow: {
    tile: 'bg-tag-yellow-soft text-tag-yellow',
    edge: 'bg-tag-yellow',
    swatch: 'bg-tag-yellow',
  },
  olive: { tile: 'bg-tag-olive-soft text-tag-olive', edge: 'bg-tag-olive', swatch: 'bg-tag-olive' },
  brown: { tile: 'bg-tag-brown-soft text-tag-brown', edge: 'bg-tag-brown', swatch: 'bg-tag-brown' },
  slate: { tile: 'bg-tag-slate-soft text-tag-slate', edge: 'bg-tag-slate', swatch: 'bg-tag-slate' },
}
