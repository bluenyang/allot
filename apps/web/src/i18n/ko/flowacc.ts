// Korean messages of 흐름의 통장·카드·이체 창 (spec 021, 0.1.10 UI rebuild), merged in src/i18n/index.ts; a module of its own so work on
// separate parts does not touch one file.
import type { Widen } from './widen'

export const flowaccKo = {
  fa: {
    title: '자금 흐름의 통장·카드·이체 창',
    keep: '그대로 두기',
    view: '보기',
    edit: '고치기',
    viewOf: '{name} 보기',
    editOf: '{name} 고치기',
    acc: {
      iconNote: '목록·흐름도에 이 아이콘이 보여요. 기본은 통장 종류의 아이콘이에요.',
      deleteHead: '통장 삭제',
      deleteText: '이 통장을 지워요. 버퍼 사용 지출이 이 통장을 쓰고 있으면 지울 수 없어요.',
    },
    bal: {
      editOf: '{date} 잔액 기록 고치기',
      none: '아직 잔액 기록이 없어요.',
      deleteHead: '잔액 기록 삭제',
      deleteText: '이 날의 잔액 기록을 지워요.',
    },
    card: {
      deleteHead: '카드 삭제',
      deleteText:
        '이 카드를 지워요. 이 카드를 쓴 지출은 카드 없이 남고 회차는 그대로예요. 버퍼 사용이 이 카드를 쓰고 있으면 지울 수 없어요.',
    },
    xfer: {
      iconNote: '목록·흐름도에 이 아이콘이 보여요. 기본은 받는 통장의 아이콘이에요.',
      noStop: '멈춤 달 없음',
      deleteHead: '정기 이체 삭제',
      deleteText: '이 정기 이체를 지워요. 잔액 예상에서도 빠져요.',
    },
    oc: {
      iconNote: '흐름도에 이 아이콘이 보여요. 기본은 지출 카드 종류의 아이콘이에요.',
      deleteHead: '지출 카드 삭제',
      deleteText: '이 지출 카드를 지워요. 카드에 넣은 항목은 지워지지 않아요.',
    },
    setup: {
      addAccount: '통장',
      addCard: '카드',
      livingManage: '생활 지출에서 관리',
    },
  },
} as const

export type FlowaccMessages = Widen<typeof flowaccKo>
