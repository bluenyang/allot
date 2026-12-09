---
spec: "024"
plan: 2
title: 큰 파일 쪼개기, Vue에서 로직 빼기, 줄 수·import 규칙을 게이트에
from: R-2, R-3, R-4, R-5, D-2, D-3
agreed: { at: 2026-12-06, words: "진행해" }
---
# plan 2 — 성격과 도메인대로 쪼개기

plan 1이 합쳐진 뒤 같은 방식으로 새 브랜치를 연다. 동작은 바꾸지 않는다(R-2).

## 바꿀 파일과 순서
1. **core 쪼개기** (R-5)
   - `calc.ts`(4,358줄)를 도메인 폴더로 나눈다: 분배, 수입, 지출·카드·할부·버퍼, 구독·플랜, 통장·잔액·예상, 달·기간·휴일·영업일, 흐름, 표시용 숫자.
   - `money-flow.ts`, `home*.ts`도 같은 기준으로 나눈다.
   - 공개 API는 `@allot/core`의 `index.ts`에서 내보낸다. 안쪽 파일끼리 순환 import는 금지한다(oxlint `import/no-cycle`).
2. **apps/api 쪼개기**
   - `mcp/views.ts`, `ops.ts`, `db/schema.ts`(테이블별), `validation.ts`(도메인별), `changes.ts`, `proposals.ts`를 300줄 안으로 나눈다.
   - 라우트는 `routes/<도메인>.ts`로 나눈다.
3. **apps/web: Vue에서 로직 빼기** (R-4)
   - `Flow.vue`(2,362줄), `Home.vue`(2,018줄), `Income.vue`, `SpendEditor.vue`, `SubsTab.vue`, `AccountDialog.vue`, `GroupPage.vue`, `InstTab.vue`, `History.vue`, `Events.vue`, `Admin.vue` 등 250줄이 넘는 Vue 파일이 대상이다.
   - 계산과 가공은 `features/<도메인>/*.ts`(composable, 가공 함수)로 옮긴다. 화면 조각은 `features/<도메인>/components/`로 나눈다.
   - Vue 파일에는 상태, 이벤트, 템플릿만 남긴다.
   - `KitGallery.vue`(3,734줄)와 `kit-gallery-data.ts`는 갤러리 구획별 컴포넌트로 나눈다.
4. **번역 파일** (R-5)
   - `i18n/ko.ts`·`en.ts`(각 약 2,500줄)와 도메인별 파일을 `i18n/<언어>/<도메인>.ts`로 나눈다. 키 이름은 그대로 두고, `check-i18n`이 통과해야 한다.
5. **Tailwind 걸이 클래스 정리**
   - 요소에 남은 걸이 클래스 약 100개(`dlg`, `fld`, `scard`, `sch`, `ic`, `tbl` …)와 그것을 찾는 변형(`[.dlg_&]:…`, `[&_.ic]:…`)을 Tailwind의 `group`/`peer`나 `data-*` 변형으로 바꾸고, 클래스를 지운다.
   - E2E는 `data-testid`로 찾는다(이미 바꿈).
6. **게이트 규칙** (R-3, R-4)
   - `.oxlintrc.json`에 줄 수 상한을 넣는다(빈 줄·주석 제외): `max-lines` ts 300, vue 250, 시험 파일 500.
   - import 제한을 넣는다: `.vue`에서 `@allot/api`·DB·`drizzle` 금지, core에서 Vue·브라우저·`store` 금지.
   - 예외는 설정에 경로와 이유를 적은 것만 둔다(예: 만들어진 스키마 스냅샷).
   - 린트 게이트가 이미 있으므로 `gates.yaml`은 바꾸지 않는다.

1~5는 영역별로 Sonnet에게 맡긴다. core, api, web(페이지별)을 서로 다른 파일만 고치는 범위로 나누고, 같은 파일을 겹쳐 고치지 않는 범위만 동시에 돌린다. 6은 마지막에, 남은 파일이 0이 된 뒤에 한다.

## 위험
- **쪼개면서 계산이 바뀌는 것**: core 단위 시험이 같은 기대값으로 통과해야 한다. `get_overview`와 화면의 숫자를 :15174 같은 데이터로 전후 비교한다.
- **Vue에서 옮긴 로직의 반응성이 깨지는 것**: computed를 함수로 옮길 때 ref를 풀어 버리면 화면이 갱신되지 않는다. composable로 옮기고 전체 E2E를 돌린다.
- **번역 키 누락**: `check-i18n`과 타입 검사(키 타입)로 잡는다.
- **걸이 클래스를 지우며 스타일이 빠지는 것**: 화면 비교(차이 0)로 잡는다.
- **max-lines에 맞추려고 의미 없이 쪼개는 것**: 리뷰에서 도메인·성격 기준이 맞는지 본다.

## 위협
- 서버 쪼개기에서 권한 검사(사용자별 RLS `asUser`, 세션 가드)가 빠진 라우트가 생기는 것: 라우트마다 가드가 그대로인지 `tests/api/*`(권한 시험 포함)로 확인하고, 리뷰에서 auth 경로를 따로 본다.
- 검증(zod) 스키마를 옮기며 받는 입력이 넓어지거나 좁아지는 것: 스키마를 옮기기만 하고, API 시험으로 같은 입력의 같은 응답을 확인한다.

## 검증
`scripts/check-run.sh`로 돌리고, 로그는 `.loctx/reports/0.1.10/monorepo-2/`에 둔다.
- plan 1의 명령 전부, 그리고 `pnpm lint`에서 max-lines 위반 0
- API 시험 전체(:15174), 전체 E2E 한 번, 화면 비교(차이 0)
- 통과 기준: 모두 exit 0, 줄 수 상한을 넘는 파일 0(예외는 설정에 적힌 것만)

## 사람이 볼 점
- 폴더를 열었을 때 도메인별로 찾을 수 있는지(예: 지출 관련은 `core/src/spending`, `web/src/features/spending`).
- Vue 파일이 템플릿과 화면 상태만 갖고 있는지.
