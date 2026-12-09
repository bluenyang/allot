---
spec: "020"
plan: 1
title: 실제 금액(저장·계산·API·MCP·스킬)과 수입 화면
from: R-1, R-2, R-3, R-5, R-6, R-8, R-11, D-1, D-2, D-3, D-4
agreed: { at: "2026-12-02", words: "진행해." }
---
# plan 1 — 실제 금액과 수입 화면 (PR 1)

## 바꿀 파일과 순서
1. **스키마** `server/db/schema.ts`: 표 `actual_amount`(D-1; 유일 키 = 대상 + 달/회차, 행 수준 보안, 원 대상 지우면 함께), `income_receipt.source`(기본 `manual`). `pnpm db:generate` → `drizzle/0065_*`, `pnpm check:migrations`.
2. **타입·검증** `src/data/types.ts`(`ActualAmount`, `ActualSource`), `server/validation.ts`(`actualAmount`: 금액 `won`, 날짜 선택, 출처 셋, 메모; `incomeReceipt.source` 선택).
3. **쓰기 규칙** `server/ops.ts`: 리소스 `actuals`(같은 키는 고침 = upsert, 변경 기록), `server/routes.ts`의 `crud` 목록, `server/state.ts`가 함께 읽음, `server/changes.ts`의 되돌리기 대상.
4. **계산** `src/lib/calc.ts`(순수): 실제 금액 고르기 하나(`actualFor`), `spendingIn`(일반·회차: 실제 우선 → 여유), 구독·구독 통장 지출의 차이 → `projectAccount`와 돈의 흐름 '남는 돈'만(D-3), 회차 `paid` = 확인됨(D-4). 줄마다 `{expected, actual, diff, confirmed}`를 내는 보기 함수.
5. **공통 창** `src/components/ActualDialog.vue`(키트 Dialog): 실제 금액(예상으로 채움)·날짜·출처·메모·'무엇이 바뀌나'(여유 또는 그 통장 남는 돈, 앞→뒤)·'예상으로 되돌리기'. 현황의 '월급 받은 금액' 창을 이것으로(`Dashboard.vue`).
6. **수입 화면** `src/pages/Income.vue`를 NextIncome대로(KPI 셋, 확인됨/예상 막대, 탭 받은 돈·정기 수입·예상과의 차이). 기존 편집기(`IncomeEditor`, `SalaryEditor`, `ReceiptEditor`, `ExtraIncomeEditor`)는 그대로 열림. 바꾸기 전 화면과 대조표(입력·보기·편집기)를 만들고 빠진 것 0.
7. **(8)** `SubEditor.vue`·`SpendEditor.vue` 날짜 칸 도움말(해외 통화일 때), i18n ko·en, MCP 도구 설명(`server/mcp/tools.ts`).
8. **MCP·문서·스킬**: `server/mcp/views.ts`·`tools.ts`(읽기 도구에 예상·실제·차이, `propose_changes`에 `actuals`), `server/docs.ts`(새 리소스, R-11 대상 `accountId` 문구), `skills/allot-receipt|allot-payday|allot-month-end/SKILL.md`와 두 플러그인 사본(`plugins/allot*/skills/`).
9. **시험**: 단위(`tests/unit/actuals.test.ts`: 실제 없음 = 지금 숫자 그대로, 일반·회차 실제 → 여유, 구독 차이 → 통장 남는 돈만, upsert, 출처), API(`tests/api/` 실제 금액 넣기·고치기·지우기·되돌리기), E2E(수입 화면, 받은 금액 넣고 되돌리기, 예전 받은 금액 기록이 그대로 읽힘).

## 위험
- **여유 숫자가 바뀜**: 실제 금액이 없을 때 모든 숫자가 그대로인지 — 단위 시험이 지금 데이터 꼴로 전/후 비교. :15174에 :15173과 같은 꼴의 시험 데이터로 확인.
- **두 곳 계산 어긋남**(현황·돈의 흐름·수입·MCP): 모두 `monthMoney` 한 길로만 — 시험이 같은 달의 여유를 세 곳에서 비교.
- **마이그레이션**: 새 표와 칸 하나뿐(값 바꿈 없음). :15174에서 예전 데이터로 먼저.
- **입력 교체**: 수입 화면·현황 창이 예전에 받던 값(받은 금액 여러 개, 날짜 비움, 메모)을 그대로 받는지 — 대조표와 E2E.

## 위협
- 다른 사용자의 구독·지출을 가리키는 실제 금액: 대상 id를 같은 사용자 안에서만 찾고(행 수준 보안 + 쓰기 규칙에서 소유 확인), 없으면 거부.
- 에이전트가 출처를 `receipt`로 꾸밈: 출처는 기록일 뿐 계산에 쓰지 않음. 제안은 사용자가 확인해야 반영(지금과 같음).

## 검증
- 게이트(typecheck·build·unit)는 커밋마다 훅.
- `pnpm check:migrations`.
- :15174(나만 씀): 브랜치 이미지로 `tests/api/` 실제 금액 검사, 바뀐 화면 E2E(수입, 현황) + 전체 E2E 한 번(데이터 칸이 바뀌므로). `scripts/check-run.sh`로, 로그는 `.loctx/reports/0.1.10/rc3/`.
- 통과 = 종료 0, 알려진 실패(`auth.spec.ts:105`)만 이름으로.

## 사람이 볼 점
- :15173에 올린 뒤 수입 화면: 받은 금액 넣기 → 확인됨 표시와 차이, 되돌리기, 여유가 차이만큼 움직임.
- 현황의 월급 받은 금액 창이 같은 창인지.
- 실제 금액을 넣지 않은 달의 숫자가 rc.2와 같은지.
