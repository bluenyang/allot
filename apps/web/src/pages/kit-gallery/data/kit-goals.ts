import { type CalChip } from '../../../components/ui/CalendarGrid.vue'
import { won } from '../../../components/ui/num'

// 목표 줄 (GoalRow): a selectable row with a goal bar
export const GROWS = [
  {
    id: 'a',
    name: '여행 적금',
    sub: '12개월 · 연 3.5%',
    tags: ['정기적금'],
    amount: won(400000),
    amountSub: '매달',
    acct: '○○은행 …1234',
    goal: { text: '목표 ₩4,800,000 · 2027.04 만기', w: 67, label: '67% · 2027년 4월 달성 예상' },
    end: won(3200000),
  },
  {
    id: 'b',
    name: '비상금',
    sub: '파킹',
    tags: ['파킹 통장', '2027-01부터'],
    amount: won(200000),
    amountSub: '구간 2 금액',
    acct: '△△은행',
    goal: { text: '목표 없음', w: null, label: '잔액을 한 번 적으면 진행을 보여 줘요' },
    end: '—',
  },
  {
    id: 'c',
    name: 'ISA',
    tags: ['ISA'],
    amount: won(840000),
    amountSub: '60%',
    acct: '○○증권',
    goal: {
      text: '연 납입 한도 ₩20,000,000',
      w: 95,
      label: '₩19,000,000 / ₩20,000,000 · 95%',
      warn: true,
    },
    end: won(10080000),
  },
]

// 달력 칸 (CalendarGrid, worker D · 일정): chips by date, a holiday, today, "+n" past three
export const CAL_EV: Record<string, CalChip[]> = {
  '2026-12-02': [{ key: 'a', name: '클라우드 저장소', amount: won(3300), tone: 'spend' }],
  '2026-12-10': [
    { key: 'b', name: '월급', amount: won(3200000), tone: 'in' },
    { key: 'c', name: '분배', amount: won(3220000), tone: 'send' },
  ],
  '2026-12-14': [
    { key: 'd', name: '카드 결제', tone: 'spend' },
    { key: 'e', name: '할부 2/12회', amount: won(150000), tone: 'spend', dashed: true },
    { key: 'f', name: '구간 2 시작', tone: 'plan' },
    { key: 'g', name: '음악', amount: won(10900), tone: 'spend' },
  ],
}

export const CAL_LEG = [
  { tone: 'in', label: '들어옴' },
  { tone: 'send', label: '보냄' },
  { tone: 'spend', label: '빠짐' },
  { tone: 'plan', label: '계획' },
] as const

export const calDay = (d: string) => `${Number(d.slice(5, 7))}월 ${Number(d.slice(8))}일`
