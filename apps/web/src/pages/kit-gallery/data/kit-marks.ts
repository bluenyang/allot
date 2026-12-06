import { markOf } from '../../../components/ui/mark'

export const MARKERS = [
  [
    '예상',
    markOf(17000, null, { name: '음악' }),
    '아직 실제 금액이 없어 예상값으로 계산해요 · 점선 테두리',
  ],
  [
    '확인됨',
    markOf(17000, { amt: 17000, date: '2026-11-14', src: 'receipt' }, { name: '음악' }),
    '실제 금액이 있어요 · 초록 체크',
  ],
  [
    '확인됨 + 차이',
    markOf(
      17000,
      { amt: 17600, date: '2026-11-14', src: 'receipt' },
      { name: '음악', note: '차이는 이 달 여유에서 빠져요' },
    ),
    '예상과 다르면 금액 아래 작은 줄에 차이',
  ],
  [
    '수입 차이',
    markOf(
      300000,
      { amt: 290000, date: '2026-11-25', src: 'manual' },
      { name: '부수입', income: true },
    ),
    '수입은 적으면 경고 색, 많으면 초록',
  ],
  [
    '취소',
    markOf(132000, null, { name: '공연 예매', off: true }),
    '취소·환불: 계산에서 빠짐 · 흐린 글자',
  ],
  ['없음', markOf(0, null, { name: '보험', none: true }), '이 달엔 결제가 없음'],
] as const
