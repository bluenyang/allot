import { won, sgn } from '../../../components/ui/num'

export const TBL = [
  { a: '생활비 통장', b: won(890000), c: won(890000), d: '±₩0', fg: 'text-ink-3' },
  { a: '△△은행 통장', b: won(260000), c: won(330000), d: sgn(70000), fg: 'text-spend-ink' },
  { a: '적금', b: won(400000), c: won(400000), d: '±₩0', fg: 'text-ink-3' },
]

export const TBL_COLS = [
  { key: 'a', label: '보냄', strong: true },
  { key: 'b', label: '10월', right: true },
  { key: 'c', label: '11월', right: true },
  { key: 'd', label: '차이', right: true },
] as const
