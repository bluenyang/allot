import { type FlowNode, type FlowLink } from '../../../components/ui/FlowRibbons.vue'
import { type MonthBand } from '../../../components/ui/MonthPicker.vue'
import { won, sgn } from '../../../components/ui/num'
import { mark as markColour } from '../../../components/ui/tone'

// ── demo values (the board's)
export const NOW = '2026-11'

export const TODAY = '2026-11-18'

export const TABS = [
  { id: 'gen', label: '일반', count: 6 },
  { id: 'inst', label: '할부', count: 5 },
  { id: 'subs', label: '구독', count: 8 },
] as const

export const SEG_F = [
  { id: 'all', label: '전체', count: 6 },
  { id: 'est', label: '예상', count: 4 },
  { id: 'ok', label: '확인됨', count: 1 },
  { id: 'off', label: '취소', count: 1 },
] as const

export const SEG_U = [
  { id: 'won', label: '원' },
  { id: 'man', label: '만 원' },
  { id: 'auto', label: '자동' },
] as const

export const PRI = [
  ['#14705A', '초록'],
  ['#0F6E73', '청록'],
  ['#1F5F8B', '파랑'],
  ['#2E3F6E', '남색'],
  ['#3A4540', '흑연'],
] as const

export const CHOICES = [
  { id: 'split', label: '나눠 내기', desc: '할부 개월 수만큼 매달 같은 금액' },
  { id: 'buffer', label: '버퍼에서', desc: '모아 둔 버퍼 통장에서 한 번에' },
  { id: 'once', label: '한 번에', desc: '이 달 여유에서 바로' },
] as const

export const DD_PAY = [
  ['all', '전체'],
  ['card', '카드'],
  ['salary', '급여 통장'],
  ['hub', '△△은행 통장'],
] as const

export const DD_ACCT = [
  ['living', '생활비 통장 · ○○은행'],
  ['hub', '△△은행 통장'],
  ['save', '적금 · ○○은행'],
  ['none', '통장 미정'],
] as const

export const band = (m: string): MonthBand | undefined => {
  if (m < '2026-08') return undefined
  const no = m >= '2027-02' ? 2 : 1
  const st = m === '2026-08' || m === '2027-02'
  return {
    color: no === 2 ? 'bg-brand' : 'bg-neutral',
    note: st ? `${no}단계` : undefined,
    noteColor: no === 2 ? 'text-brand' : 'text-ink-2',
    aria: no === 2 ? '2단계 적금 증액' : '1단계 기본 분배',
  }
}

export const KPIS4 = [
  {
    icon: 'in',
    tone: 'in',
    label: '들어옴',
    value: won(3200000),
    lines: [
      {
        text: '월급 25일 · 1곳',
        tip: '월급은 25일에 급여 통장으로 들어와요. 주말·공휴일이면 그 앞 평일로 앞당겨요.',
      },
      '',
    ],
  },
  { icon: 'out', tone: 'out', label: '− 보냄', value: won(3220000), lines: ['26일 · 5곳', ''] },
  {
    icon: 'receipt',
    tone: 'spend',
    label: '− 빠짐',
    value: won(258250),
    lines: ['이 달 지출 2건', ''],
  },
  {
    icon: 'wallet',
    tone: 'warn',
    label: '= 여유',
    value: won(-278250),
    lines: [`분배 후 잔액 ${won(-20000)}`, `이 달 지출 ${won(-258250)}`],
    link: { label: '조정 →', to: '/flow' },
  },
] as const

// 위아래 막대: more / less than expected, a month with no difference, this month bold
export const DIFF = [
  ['6월', 0],
  ['7월', 120000],
  ['8월', -45000],
  ['9월', 20000],
  ['10월', -180000],
  ['11월', 115000],
] as const

export const DFULL = [
  '2026년 6월',
  '2026년 7월',
  '2026년 8월',
  '2026년 9월',
  '2026년 10월',
  '2026년 11월',
]

export const dbars = DIFF.map(([l, v], i) => ({
  label: l,
  value: v,
  current: i === 5,
  short: v === 0 ? '0' : `${v > 0 ? '+' : '−'}${Math.abs(v) / 10000}만`,
  tip: `${DFULL[i]} · 예상 ${won(3350000)} · 받은 돈 ${won(3350000 + v)} · 차이 ${sgn(v)}`,
}))

export const NODES: FlowNode[] = [
  {
    key: 'sal',
    x: 0,
    y: 150,
    w: 150,
    h: 96,
    name: '급여 통장 · 25일',
    amount: won(3200000),
    big: true,
  },
  {
    key: 'liv',
    x: 250,
    y: 20,
    w: 196,
    h: 60,
    name: '생활비 통장',
    amount: won(890000),
    icon: 'wallet',
    tone: 'living',
  },
  {
    key: 'hub',
    x: 250,
    y: 92,
    w: 196,
    h: 60,
    name: '△△은행 통장',
    amount: won(330000),
    icon: 'landmark',
    tone: 'spend',
  },
  {
    key: 'sav',
    x: 250,
    y: 164,
    w: 196,
    h: 60,
    name: '적금',
    amount: won(400000),
    icon: 'piggy',
    tone: 'saving',
  },
  {
    key: 'emg',
    x: 250,
    y: 236,
    w: 196,
    h: 60,
    name: '비상금',
    amount: won(200000),
    icon: 'umbrella',
    tone: 'saving',
  },
  {
    key: 'inv',
    x: 250,
    y: 308,
    w: 196,
    h: 60,
    name: '증권 계좌 5곳',
    amount: won(1400000),
    icon: 'trend',
    tone: 'invest',
  },
  {
    key: 'payL',
    x: 520,
    y: 20,
    w: 170,
    h: 60,
    name: '정기결제 2건',
    amount: won(45000),
    icon: 'repeat',
    tone: 'spend',
  },
  {
    key: 'pay',
    x: 520,
    y: 92,
    w: 170,
    h: 60,
    name: '정기결제 7건',
    amount: won(154110),
    icon: 'repeat',
    tone: 'spend',
  },
  {
    key: 'house',
    x: 520,
    y: 164,
    w: 170,
    h: 60,
    name: '주택청약',
    amount: won(100000),
    icon: 'home',
    tone: 'saving',
  },
]

export const LK = [
  ['liv', 'sal', 'liv', 890000, 'living', '급여 통장 → 생활비 통장'],
  ['hub', 'sal', 'hub', 330000, 'spend', '급여 통장 → △△은행 통장'],
  ['sav', 'sal', 'sav', 400000, 'saving', '급여 통장 → 적금'],
  ['emg', 'sal', 'emg', 200000, 'saving', '급여 통장 → 비상금'],
  ['inv', 'sal', 'inv', 1400000, 'invest', '급여 통장 → 증권 계좌 5곳'],
  ['payL', 'liv', 'payL', 45000, 'spend', '생활비 통장 → 정기결제 2건'],
  ['pay', 'hub', 'pay', 154110, 'spend', '△△은행 통장 → 정기결제 7건'],
  ['house', 'hub', 'house', 100000, 'saving', '△△은행 통장 → 주택청약'],
] as const

export const LINKS: FlowLink[] = LK.map(([key, from, to, value, c, nmx]) => ({
  key,
  from,
  to,
  value,
  color: markColour(c),
  tip: `${nmx} · ${won(value)} · ${Math.round((value / 3200000) * 100)}%`,
}))

export const ROWS = [
  {
    key: 'gift',
    name: '경조사비',
    sub: '동료 결혼식',
    ic: 'gift',
    s1: '11/15 결제 · 급여 통장',
    s2: '11월 · 여유에서',
    est: 100000,
    date: '2026-11-15',
    unit: '경조사',
  },
  {
    key: 'coat',
    name: '겨울 외투',
    sub: '생활',
    ic: 'shirt',
    s1: '11/18 결제 · 카드 · 일시불',
    s2: '12월 · 12/16 청구 · 여유에서',
    est: 159000,
    date: '2026-11-18',
    unit: '생활',
  },
  {
    key: 'sw',
    name: '소프트웨어 라이선스',
    sub: '사진 편집 · 영구 사용',
    ic: 'laptop',
    s1: '11/24 결제 · △△은행 통장',
    s2: '11월 · △△은행 통장 이체에',
    est: 67620,
    date: '2026-11-24',
    unit: 'USD 49.00',
  },
  {
    key: 'show',
    name: '공연 예매',
    sub: '환불 받음',
    ic: 'ticket',
    s1: '10/28 결제 · 카드 · 일시불',
    s2: '반영 안 함',
    est: 132000,
    date: '2026-10-28',
    unit: '여가',
    off: true,
  },
] as const
