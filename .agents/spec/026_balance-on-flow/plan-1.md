---
spec: "026"
plan: 1
title: 0 미만 잔액과 흐름 카드의 진한 경고
from: R-1, R-2, R-3, R-4, R-5, D-1, D-2, D-3, D-4, D-5
agreed: "2026-12-10 — 사용자: \"해봐\""
---
# plan 1 — 0 미만 잔액과 흐름 카드의 진한 경고

## 바꿀 파일과 순서
각 단계는 커밋 하나다.

1. **0 미만 잔액 (R-1, D-1)**
   - `apps/api/src/db/schema/accounts.ts`: `account_balance_amount_nonneg` check를 지운다.
   - `pnpm db:generate`로 마이그레이션 `0070_*`을 만들어 커밋한다. `pnpm check:migrations`를 돌린다.
   - `apps/api/src/validation/common.ts`: `signedWon` (−INT_MAX ~ INT_MAX 정수)를 둔다. `validation/accounts.ts`의 `balance.amount`가 그것을 쓴다. `deposit`은 `won` 그대로다.
   - `apps/api/src/mcp/tools/write.ts`: 잔액 기록 설명에 "0 미만 = 마이너스 통장"을 넣는다. `list_accounts` 보기는 손대지 않는다.
   - `apps/web/src/features/flow/dialogs/components/BalanceDialogs.vue`: 검사를 "숫자인가"로 바꾼다.
2. **달 말 잔액 계산 (R-2, D-2)**
   - `packages/core/src/accounts/projection.ts`: `monthEndBalance(acc, st, off, ym)`를 둔다. 보는 달이 끝나기 전의 마지막 기록에서 세고, 그런 기록이 없으면 0에서 센다.
   - `packages/core/src/accounts/index.ts`와 `calc` 내보내기에 넣는다.
   - 단위 테스트는 `packages/core/tests/`에 둔다. 경우: 기록 있음, 기록 없음, 기록이 보는 달 뒤, 0 미만 기록, 통장 시트 예측(`projectAccount`)과 같은 값.
3. **카드의 진한 경고 (R-3, R-4, D-3, D-4, D-5)**
   - `apps/web/src/features/flow/page/flowMapCards.ts`: 통장마다 `monthEndBalance`를 구한다. 휴일은 상자의 예측과 같은 방법(`needsHolidays` / `offDays`)으로 센다. 0 미만이면 `deep`이고 `잔액` 줄을 붙인다.
   - `useFlowRibbons.ts`, `useFlowMiniMaps.ts`: `deep`을 넘기고, 숨은 말은 "잔액 부족"이다.
   - `components/ui/flow-ribbons.ts`(`edge`, `ground`), `FlowCard.vue`, `FlowMini.vue`: `deep`의 테두리와 바탕은 `warn-ink` / `warn-line`이다.
   - i18n `mf.balance` (잔액 / Balance)와 `mf.deepSr` (잔액 부족 / Balance below zero).
   - 키트 갤러리에 `deep` 예시를 하나 넣는다. DESIGN.md에 "경고 두 단계"를 적는다.
4. **말 잔액 예상 (R-5)**
   - `useFlowBoxData.ts`, `useFlowBoxHead.ts`: "{달} 말 잔액 예상" 값은 `monthEndBalance`, 도움말은 실제 값이다. 막대 높이만 0 아래를 그리지 않는다.
5. **문서**: `docs/ROADMAP.md`의 0.2.1 줄에 넣는다. spec 026의 상태를 바꾼다.

## 위험
- **마이그레이션과 돈 계산** (RISK_PATHS): 리뷰 뒤 고친 곳은 다시 리뷰한다.
- **R-2의 값이 남음과 어긋날 수 있다.** 잔액 예측의 `movesIn`과 흐름의 `accountLeft`는 같은 돈을 다른 길로 센다. 잔액 줄은 통장 시트의 예측과 맞추고, 남음과 같다고 말하지 않는다. E2E에서 두 화면의 값이 같은지 확인한다.
- **카드 높이**: 다섯째 줄이 생기면 모든 카드가 한 줄만큼 높아진다 (`nodeH`). 지도가 길어지는지 화면에서 본다.
- **휴일 데이터**: `offDays`가 없을 때 빈 집합으로 세면 날짜가 하루 이틀 옮겨질 수 있다. 상자의 예측과 같은 방법이라 둘이 어긋나지는 않는다.

## 위협
- 받는 범위가 넓어지기만 한다 (0 미만 잔액). 권한, 인증, 다른 사용자의 데이터와는 관계가 없다. API는 `userScoped` 그대로다.
- 기존 데이터는 바뀌지 않는다. 마이그레이션은 check 하나를 지울 뿐이다. 되돌리려면 0 미만 기록을 먼저 지워야 한다. CHANGELOG에 적는다.

## 검증
- 게이트: format, lint, typecheck, build, validity, unit.
- core 단위 테스트: 2단계의 경우들.
- API 확인 `tests/api/balance-signed.mjs` (새 파일):
  - 0 미만 잔액을 만들고 읽고 고치고 지운다. 0과 큰 값도 전처럼 받는다.
  - 넣은 돈이 0 미만이면 거부한다 (지금과 같다).
  - 범위 밖과 소수는 거부한다 (지금과 같다).
- E2E (:15174, `allot:test`):
  - 잔액 기록 대화상자가 −값과 +값을 저장하고 다시 읽는다 (입력 비교).
  - 0 미만 잔액 기록을 둔 급여 통장 카드: 진한 경고, `잔액 −₩…` 줄, 줄이 모두 카드 안, 카드 설명이 "잔액 부족"으로 시작.
  - 기록이 없는 통장에서 그 달이 모자라면 진한 경고다.
  - 잔액이 0 이상이고 남음 < 0이면 노랑이고 잔액 줄이 없다.
  - 상자의 말 잔액 예상이 카드의 잔액 줄과 같다.
  - `flow.spec.ts`, `account-dialog.spec.ts`, `spending-1-views-general.spec.ts` 전체.
- 모든 테스트에 `tests/validity.yaml` 항목이 있다. `pnpm check:migrations`.

## 사람이 볼 점
- :15173에 올린 뒤 진한 경고의 색이 노랑과 충분히 다른가 (라이트, 다크).
- 잔액 기록이 없는 통장이 0에서 세어져 진한 경고가 되는 것이 거슬리는가. 그런 통장에 잔액 기록을 하나 적으면 풀린다.
