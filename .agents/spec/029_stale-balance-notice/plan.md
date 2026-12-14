---
spec: "029"
plan: 1
title: 오래된 잔액 기록 알림과 카드값 다음 날 알림
from: R-1, R-2, R-3, D-1, D-2, D-3
agreed: "2026-12-14 — 사용자: \"어 진행해.\""
---
# plan — 잔액 기록 알림 둘과 일수 설정 (PR 하나)

## 바꿀 파일과 순서
단계마다 커밋 하나다. 브랜치는 `feat/stale-balance-notice`다.

1. **설정 칸 `balanceStaleDays` (D-2)**
   - `apps/api/src/db/schema/settings.ts`: `balance_stale_days integer not null default 35`. `pnpm db:generate`로 마이그레이션 하나(0072)를 만들고 커밋한다. 이름은 다시 만들지 않는다.
   - `apps/api/src/validation/settings.ts`: `balanceStaleDays: z.number().int().min(0).max(INT_MAX).optional()`. 본문에서 빠지면 저장된 값이 그대로다(다른 칸과 같다).
   - 설정 행과 `Settings`를 잇는 곳(API의 state 읽기와 쓰기, `subRound`를 따라 찾는다), `packages/core/src/data/models/settings.ts`(`balanceStaleDays?: number`), `data/defaults.ts`(35).
   - MCP: `get_overview`는 설정을 통째로 준다. `mcp/tools/write.ts`의 설정 설명과 `apps/api/src/docs.ts`의 settings 설명에 이 칸을 더한다.
   - `pnpm check:migrations`가 "no change"여야 한다.
2. **알림 계산 (D-1, D-3)**
   - `packages/core/src/accounts/balance-notice.ts`(새 파일, 순수 함수)
     - `lastRecord(accountId, balances)`
     - `lastBillDay(account, cards, settings, off, today)`: 앞·이번·다음 달력 달의 `monthDay(…, billingDayOf(card, settings), shiftOf(settings, 'billing'), off)`, 오늘보다 앞의 가장 늦은 날
     - `quietStopped(account, state, ym)`: 멈췄고 카드도 구독도 내지 않는 통장
   - `packages/core/src/notices.ts`
     - `Notice`에 `balanceStale { accountId, name, lastDate, days }`와 `balanceAfterBill { accountId, name, billDate, lastDate }`를 더한다. 묶음은 `budget`, 주소는 `/flow?account=<id>`다.
     - 일수가 0이면 둘 다 없다. 기록이 없는 통장도 없다.
     - 같은 통장에 둘 다 맞으면 `balanceAfterBill`만 낸다.
   - 단위 테스트(`packages/core/tests/balance-notice.test.ts`)와 `tests/validity.yaml` 항목은 같은 커밋에 넣는다.
     - 35일 경계(34, 35일)
     - 0이면 꺼짐
     - 기록 없음
     - 멈춘 통장: 카드 없음이면 빠지고, 카드 있음이면 남는다
     - 대금일 당일 기록이 알림을 지움
     - 앞당김 규칙으로 앞 달로 옮겨진 대금일 (spec 029 N-9의 예)
     - 카드 둘의 다른 대금일
     - 결제 통장 없는 카드
     - 옛 날짜로 적은 기록
3. **종 알림과 MCP의 글**
   - `apps/web/src/components/shell/NoticeDialog.vue`와 i18n `shell.ts`(ko, en)
     - "{통장} 잔액 기록이 {n}일 지났어요 · 마지막 {날짜}"
     - "{통장} · {날짜} 카드값이 나갔어요. 잔액을 적어 주세요"
   - `apps/api/src/mcp/views/notices.ts`(`noticeText`, 목록), `mcp/tools/read-lists.ts`의 `list_notifications` 설명
4. **`/flow?account=<id>` (D-1의 주소)**
   - `apps/web/src/components/flow/FlowSetup.vue`: `tabFromQuery`와 같은 방식으로 `account`를 읽는다. 내 통장이면 `accView`를 그 통장으로 열고, 시트의 잔액 적기 창(`BalanceDialogs` `open()`)을 연다. 그다음 주소에서 `account`를 지운다. 모르는 id는 아무것도 하지 않는다.
   - 시트가 잔액 적기 창을 바로 열 수 있게 `AccountSheet.vue`에 prop 하나(`openBalance`)를 둔다.
5. **설정의 "알림" 칸 (R-2)**
   - `apps/web/src/pages/Settings.vue`: `TABS`에 `notify`를 더하고 `soon`을 뗀다. `ICONS.notify = 'bell'`이다.
   - `apps/web/src/router.ts:98`: 주소에 `notify`를 더한다.
   - `apps/web/src/components/settings/NotifyTab.vue`(새 파일)
     - 숫자 칸 하나, "잔액 기록 알림: {n}일이 지나면 알려요 · 0이면 끔"
     - 설정 API로 저장하고, 스토어는 서버의 답을 받는다
   - i18n `settings.ts`(ko, en)
6. **API 확인과 E2E**
   - `tests/api/`에 설정 확인 하나: `balanceStaleDays`
     - 빠지면 그대로
     - 0과 400을 저장하고 다시 읽음
     - −1과 1.5는 400
   - `tests/e2e/stale-balance.spec.ts`
     - 설정 알림 칸에서 일수를 바꾸고 다시 읽음
     - 오래된 기록이 있는 통장의 알림이 종에 뜸 → 누르면 그 통장의 잔액 적기 창이 열림 → 오늘 잔액을 적으면 알림이 사라짐
     - 카드값 다음 날 알림
   - 둘 다 `tests/validity.yaml` 항목과 함께 넣는다.
7. **문서**
   - CHANGELOG의 0.2.1 줄: 마이그레이션 0072. 되돌릴 때는 칸 하나를 버리는 것이다.
   - ROADMAP은 이미 바뀌었다.

## 위험
- **첫날의 알림 수.** 배포한 날, 기록이 35일보다 오래된 통장마다 알림이 하나씩 뜬다. 그건 뜻한 동작이다. 단위 테스트와 :15174의 시드 계정으로 개수를 본다.
- **오늘의 날짜.** 종 알림은 `localToday()`, MCP는 사용자 시간대의 `dayOf`를 쓴다. 둘이 다르면 같은 날 다른 목록이 된다. API 확인에서 MCP `list_notifications`와 화면의 목록을 같은 날로 비교한다.
- **대금일 창.** 앞당김·미룸 규칙과 달 경계에서 날을 놓칠 수 있다. 단위 테스트의 경계 사례로 잡는다.
- **KeepAlive 페이지의 주소 처리.** `/flow`가 다른 페이지에서 돌아올 때 `account`를 두 번 읽거나 못 읽을 수 있다. E2E가 다른 페이지에서 알림을 눌러 들어오는 길을 탄다.
- **설정 본문.** 이 칸을 필수로 만들면 지금 클라이언트의 설정 저장을 거부한다(spec change). 선택 칸으로 두고 API 확인이 "빠지면 그대로"를 본다.
- **마이그레이션.** 기본값이 있는 칸 하나라 지금 행은 35가 된다. `check:migrations`로 어긋남이 없는지 본다.

## 위협
- **주소의 `account` id.** 다른 사람의 id를 넣어도 스토어에 그 통장이 없으니 아무것도 열리지 않는다. 서버 데이터는 이미 사용자별로 나뉜다(RLS).
- **설정 값.** zod가 정수 0..INT_MAX만 받는다. 아주 큰 값은 알림을 사실상 끄는 것과 같고 해가 없다.
- **AI 제안.** 설정은 AI가 제안할 수 있다. 바뀌는 것은 사용자가 대기 중인 변경에서 확인한 뒤뿐이다.

## 검증
- 게이트: `pnpm format:check`, `lint`, `typecheck`, `build`, `test:validity`, `test:unit` (lefthook). 기록은 `.loctx/reports/gates/<tree>.log`.
- `pnpm check:migrations`
- :15174에서 확인한다. `docker build -t allot:test .`, `bash scripts/test-server/up.sh` 뒤에 돌린다. 모두 `scripts/check-run.sh`로 돌리고 로그는 `.loctx/reports/0.2.1/`에 둔다.
  - `pnpm e2e` (`tests/e2e/stale-balance.spec.ts`, 그리고 바뀐 화면의 E2E: settings, flow, shell-header)
  - `node tests/api/<설정 확인>.mjs`
- 통과는 모든 단계의 exit가 0인 것이다.

## 사람이 볼 점
- 종 알림의 두 문구와, 첫날 뜨는 알림의 개수.
- 설정 > 알림 칸의 모습과 "0이면 끔" 안내.
- 알림을 누르면 흐름의 그 통장 잔액 적기 창이 바로 열리는지.
- :15173에 스테이징한 뒤 실제 통장들로 확인할 수 있다.
