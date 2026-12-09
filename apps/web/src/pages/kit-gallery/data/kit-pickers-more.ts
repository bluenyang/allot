export const ACC = [
  ['#E0670E', '주황'],
  ['#C98A00', '호박'],
  ['#D2493B', '적갈'],
  ['#7A5AB8', '보라'],
] as const

export const DD_OFF = [
  ['none', '연결 안 함 · 분배 대상은 통장에 연결해야 해요'],
  ['hub', '△△은행 통장 · 월급이 들어오는 통장이라 고를 수 없어요'],
  ['living', '생활비 통장 · ○○은행'],
  ['save', '적금 · ○○은행'],
] as const

export const CKL = [
  { id: 'music', label: '음악 스트리밍', sub: '카드 · 생활비 카드' },
  { id: 'video', label: '영상 스트리밍', sub: '생활비 통장' },
  { id: 'cloud', label: '클라우드', why: "'고정 지출'에 들어 있어요" },
  { id: 'news', label: '뉴스 구독', why: '△△은행 통장에서 나가요' },
]
