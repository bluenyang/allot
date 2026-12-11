---
spec: "027"
plan: 2
title: 버퍼 지출 표시와 다음 결제일
from: R-1, R-2, D-1, D-2
agreed: "2026-12-12 — 사용자: \"진행\""
---
# plan 2 — 버퍼 지출 표시와 다음 결제일 (PR 2, plan 1 뒤)

## 바꿀 파일과 순서
단계마다 커밋 하나다.

1. **버퍼 대금 계산 (D-1)**
   - `packages/core/src/spending/`에 `bufferBill(sp, cards, settings, off)`를 둔다. 반환은 `{ date, amount }`다.
     - `date`는 `cardBillDate(sp.bought, card, …)`, `amount`는 살아 있는 회차의 합이다.
   - `accounts/moves.ts`의 버퍼 대금도 이 함수를 쓴다. 같은 값이다.
   - `money/month.ts`의 `spendState`: 버퍼 지출의 대금일을 `bufferBill`로 바꾼다(버그 수정).
   - 단위 테스트: 대금일(주말·공휴일, `usageFrom`), 금액, 취소, 대금 상태.
2. **할부 탭 (R-1)**
   - `features/spend/installments/instCard.ts`, `instDetail.ts`, `InstRoundsTable.vue`, `InstCard.vue`, `useInstSummary.ts`: 버퍼 지출에 "카드 결제 {날짜} {금액}" 줄을 두고, 회차는 "채우기 k/n", 날짜 열은 "채우는 날".
   - `noteBuffer`의 "이자 없는 할부와 같은 효과" 문장은 뺀다. i18n은 `spending/tabs.ts`, ko와 en.
   - 입력 비교: 버퍼 지출 편집과 중도 완납 흐름은 그대로다.
3. **일정, 현황, 알림, CSV (R-1)**
   - `features/events/calendar/build.ts`: 카드 결제 일정 하나를 더하고, 채우기는 "채우기 k/n"으로 한다.
   - `homePays.ts`(결제 예정), `lib/labels.ts`(`roundSuffix`), `homeCsv.ts`, `lib/spending-csv.ts`도 같게 한다.
   - `core/notices.ts`의 `round` 알림: 버퍼일 때 "채우기 k/n"이다. `NoticeDialog.vue`, MCP `views/notices.ts`도 같다.
   - 흐름 대금 상자의 채우기 이름: `useFlowNames.ts`에서 "버퍼 채우기"로.
4. **MCP (R-1)**: `views/spending.ts`에서 버퍼 지출에 `cardId`, `refillFrom`, `billDate`를 더한다. `read-overview.ts`의 설명에 버퍼 지출을 적는다.
5. **다음 결제일 계산 (D-2)**
   - `accounts/moves.ts`: `Move`에 `bill?: string`(카드 id)을 단다. 카드 회차, 카드로 내는 구독(`subscriptions/charges.ts`), 버퍼 대금에 붙인다.
   - `accounts/`에 `nextBill(acc, st, off, today)`를 둔다.
     - 그 통장이 내는 카드마다 오늘 이후 첫 대금일을 찾고, 가장 이른 날을 고른다.
     - `need`는 그날의 `bill` 이동의 합이다.
     - `have`는 대금일까지의 잔액이다. 기록에서, 없으면 그 달 초 0에서 센다(spec 026). 그날의 `bill` 이동 앞까지다.
   - 단위 테스트: 기록 있음, 기록 없음, 같은 날 들어오는 돈, 카드 둘의 다른 날, 주말로 밀린 대금일, 급여 통장.
6. **알림과 상자 (R-2)**
   - `core/notices.ts`: `billShort`(id `bill:{accountId}:{date}`, budget).
   - `NoticeDialog.vue`와 i18n `shell.ts`, MCP `views/notices.ts`(`noticeText`, `notificationList`), `read-lists.ts`의 설명.
   - 흐름 상자: `useFlowBoxHead.ts` 또는 `BoxAccountMore.vue`에 "다음 결제 {날짜} · 필요 · 있음" 줄을 둔다. 모자라면 있음이 경고색이다.
7. **문서**: DESIGN.md(버퍼 지출 표기), ROADMAP의 0.2.1 줄, spec 020 R-7/R-9/R-10이 spec 027로 옮겨졌다는 메모.

## 위험
- **돈 계산** (risk path: `packages/core`): `bufferBill`이 `moves.ts`의 대금과 같은 값인지 단위 테스트로 묶는다. `spendState` 수정으로 "대금 중" 상태가 바뀌는 지출이 생긴다(옳은 쪽으로).
- **날짜**: 대금일이 주말·공휴일로 밀리는 달, `usageFrom`이 있는 카드. 휴일 데이터가 없는 날은 빈 집합이다(지금처럼).
- **할부 탭 입력 교체**: 표시만 바뀌고 편집기는 그대로다. 예전 버퍼 지출을 저장하고 다시 읽는 E2E를 둔다.
- **알림이 너무 자주**: 기록 없는 카드 대금 통장은 0에서 세므로 늘 모자랄 수 있다. 사용자가 :15173에서 본다. 필요하면 기록 없는 통장은 알림을 빼는 쪽으로 정한다.

## 위협
- 없음. 읽기 계산과 표시다. MCP 읽기는 지금처럼 사용자 범위다.

## 검증
- 게이트, core 단위 테스트(1, 5단계).
- API 확인: MCP `list_spendings`, `list_notifications`의 새 필드와 알림 (`tests/api/`의 MCP 확인에 더한다).
- E2E (:15174)
  - 할부 탭의 버퍼 지출: 카드 결제 줄, 채우기 k/n, 채우는 날.
  - 일정의 카드 결제와 채우기, 현황 결제 예정.
  - 다음 결제 줄과 모자랄 때의 알림.
  - 입력 비교(버퍼 지출 저장, 다시 읽기).
  - E2E 전체 한 번.

## 사람이 볼 점
- 버퍼 지출이 할부처럼 보이지 않는지.
- 기록 없는 카드 대금 통장에 알림이 너무 자주 뜨지 않는지.
