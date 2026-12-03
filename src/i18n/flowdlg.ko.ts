// Korean messages of 자금 흐름의 분배·구간 창 (spec 021, 0.1.10 UI rebuild), merged in src/i18n/index.ts; a module of its own so work on
// separate parts does not touch one file.
import type { Widen } from './ko'

export const flowdlgKo = {
  fd: {
    title: '자금 흐름의 분배·구간 창',
    target: {
      delHead: '분배 대상 삭제',
      delText: '이 분배 대상을 자금 흐름에서 지워요.',
    },
    phase: {
      delHead: '구간 삭제',
      delText: '이 구간과 구간에 정한 금액을 지워요.',
      amounts: '이 구간의 금액',
    },
    split: {
      lead: '여유를 나누는 항목이에요. 연필 버튼으로 고쳐요.',
      delHead: '여유 분배 항목 삭제',
      delText: '이 항목을 여유 나누기에서 지워요.',
    },
    adjust: {
      reasonOff: '이유는 이번 달만 바꿀 때 남아요.',
    },
    pay: {
      reset: '이번 달 들어올 돈으로 되돌리기',
    },
  },
} as const

export type FlowdlgMessages = Widen<typeof flowdlgKo>
