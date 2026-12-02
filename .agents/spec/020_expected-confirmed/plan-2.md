---
spec: "020"
plan: 2
title: 지출 화면, 버퍼 사용 표시, 다음 결제일 알림, 색 고르기
from: R-3, R-4, R-7, R-9, R-10, D-5, D-6
agreed: { at: "2026-12-02", words: "진행해." }
---
# plan 2 — 지출 화면과 나머지 (PR 2, plan 1 머지 뒤)

## 바꿀 파일과 순서
1. **지출 화면** `src/pages/Spending.vue`, `src/components/SpendGeneral.vue`, `SpendInstallments.vue`, `src/pages/Subscriptions.vue`를 NextSpend대로: KPI 셋, 달 막대(일반·할부·구독), 탭(개수, 탭마다 추가), 일반 거르기(전체·예상·확인됨·취소), 구독 영수증 거르기(전체·미확인·확인됨 — 그 달 실제 금액 기준; '금액·VAT 확인함' 체크는 Q-1대로 남음), 줄마다 '실제 금액 넣기'(plan 1의 `ActualDialog`). 편집기(`SpendEditor`, `RoundEditor`, `PayOffDialog`, `SubEditor`, `PlanChangeEditor`)는 그대로. 바꾸기 전 화면과 대조표, 빠진 것 0.
2. **(5) 버퍼 사용** `SpendInstallments.vue`(또는 일반 탭으로 옮길지 캔버스대로)와 i18n: "카드로 한 번 냄(날짜·금액) → 버퍼 채움 n회"로 읽히게. 계산은 그대로.
3. **(10) 다음 결제일** `src/lib/calc.ts`(순수): `nextBillNeed(account)` = 다음 카드 결제일의 대금 합 vs 마지막 잔액 기록에서 그날까지의 예상. `src/lib/notices.ts`에 `billShort`, MCP `list_notifications`도 같은 알림. 화면: 지출 화면의 카드 묶음과 현황 알림.
4. **색** `server/db/schema.ts`(`bank_account.color`, `outgo_card.color`, 키트 색 8가지 이내의 이름 또는 비움), `pnpm db:generate`, `server/validation.ts`, 통장·지출 카드 편집 창에 색 고르기(키트 부품), `src/lib/flow-look.ts`가 고른 색 우선, `server/docs.ts`.
5. **시험**: 단위(`nextBillNeed`, 색 고르기 → 톤), E2E(지출 세 탭, 실제 금액 넣고 거르기, 예전 지출·할부·구독 값을 저장해 다시 읽음, 색 고르고 흐름도에 보임, 모자란 결제일 알림).

## 위험
- **입력 교체가 큼**(지출 세 탭): 대조표 + 예전 값 저장·다시 읽기 E2E. 빠진 보기·편집기가 있으면 커밋 전에 멈춤.
- **(10)의 날짜 계산**: 결제일이 주말·공휴일로 밀리는 규칙(rc.1)을 그대로 써야 함 — 시험에 밀리는 달 포함.
- **색 대비**: 8가지 모두 라이트·다크에서 `tests/contrast.mjs` 통과.

## 위협
- 색 칸에 임의 문자열(CSS 주입): 이름 목록 밖은 거부(새 칸이라 예전 입력 거부 아님), 화면은 이름 → 토큰으로만 바꿈.

## 검증
- 게이트는 커밋마다. 마이그레이션이 있으므로 `pnpm check:migrations`.
- :15174(나만 씀): 바뀐 화면 E2E + 전체 E2E 한 번, `tests/api/`. `scripts/check-run.sh`, 로그 `.loctx/reports/0.1.10/rc3/`.

## 사람이 볼 점
- 지출 세 탭이 캔버스와 같은 순서·모양인지, 예전에 하던 일이 다 되는지.
- 버퍼 사용 지출이 할부처럼 보이지 않는지.
- 카드 대금이 모자란 통장에 알림이 뜨는지(테스트 통장으로).
- 고른 색이 흐름도의 카드와 띠에 같이 보이는지.
