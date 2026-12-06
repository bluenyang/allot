---
id: "024"
slug: monorepo-structure
version: 0.1.10
status: in-progress
intents: []
---
# 모노레포로 나누고, 파일은 성격과 도메인대로

## 왜
사용자의 말(2026-12-06).
- "대충 코드 한 파일에 때려박지 말고, 재사용성 생각해서 분리해. 성격따라, 도메인 따라 파일 분리하고 폴더 나눠서 저장하라구."
- "css도 하나만 쓰지말고, tailwind.css용, font용 등등 이렇게 쓰라고."
- "oxlint 이용해서 파일 라인수까지 제한하고, vue 파일에는 해당 컴포넌트 UI 관련로직과 동작만 두게 해. 이외의 도메인관련 처리함수나 비즈니스 로직은 해당 로직을 담당하는 폴더/파일에서 하게 해."
- 방향은 pnpm 모노레포로 정함(같은 날 질문의 답: "pnpm 모노레포 (Recommended)").

지금 모양(2026-12-06, oxfmt 포맷 뒤 줄 수):
- 한 패키지에 화면(`src/`)과 서버(`server/`)가 함께 있다. 서버는 `src/lib`와 `src/data`를 가져다 쓴다(AGENTS.md: `server/ → src/lib, src/data`).
- 300줄 넘는 파일 70개, 500줄 넘는 파일 31개, 1,000줄 넘는 파일 11개.
  - 가장 큰 파일: `src/lib/calc.ts` 4,358줄, `KitGallery.vue` 3,734줄, `i18n/en.ts`·`ko.ts` 각 약 2,500줄, `Flow.vue` 2,362줄, `Home.vue` 2,018줄, `server/mcp/views.ts` 1,495줄, `server/ops.ts` 1,377줄, `server/db/schema.ts` 1,306줄.
- 화면 파일 안에 계산과 데이터 가공이 섞여 있다(예: 흐름 지도의 열·카드 만들기, 현황의 숫자·목록).
- 스타일은 Tailwind 전환 중이다(사용자가 처음 정한 스택, 2026-12-06 시작). 이 spec은 그 전환이 끝난 뒤에 시작한다.

**버린 대안.**
- 지금 한 패키지에서 폴더만 정리: 사용자가 모노레포를 골랐다. 한 패키지로는 "Vue는 DB·서버 코드를 못 가져온다" 같은 경계를 lint 규칙으로만 막을 수 있다.
- 패키지를 더 잘게(`packages/ui`, `packages/i18n`, `packages/db` …): 지금 쓰는 곳이 하나뿐인 코드까지 패키지로 만들면 빌드·설정만 늘어난다. 둘 이상의 앱이 쓰는 코드만 패키지로 둔다.

## 요구
### R-1 세 덩어리
`packages/core`(화면도 DB도 모르는 도메인 코드), `apps/web`(Vue), `apps/api`(Hono)의 pnpm 작업공간이다. `apps/web`과 `apps/api`는 `core`를 패키지로 가져오고, `core`는 둘 중 어느 것도 가져오지 않는다. `apps/web`은 `apps/api`를, `apps/api`는 `apps/web`을 가져오지 않는다.

### R-2 동작은 그대로
옮기고 나누는 일만 한다. 화면·API·계산 결과·저장 형식·마이그레이션은 바뀌지 않는다. 바뀌기 전과 같은 단위·API·E2E 시험이 같은 기대값으로 통과한다. 운영 이미지(`ghcr.io/bluenyang/allot`)는 같은 모양으로 뜬다(한 Node 프로세스가 화면과 API, 시작할 때 마이그레이션).

### R-3 파일 줄 수 상한
oxlint `max-lines`가 게이트에서 막는다(빈 줄·주석 제외). 상한 값은 Q-1. 상한을 넘는 파일은 하나도 남지 않는다. 예외는 설정에 경로와 이유를 적은 것만(예: 만들어진 DB 스키마 스냅샷).

### R-4 Vue 파일에는 화면만
`.vue` 파일은 그 컴포넌트의 화면 상태와 동작(무엇을 보이고, 누르면 무엇을 부르는지)만 가진다. 돈 계산, 날짜·기간 규칙, 데이터 가공, 저장 규칙은 `core`나 `apps/web`의 도메인 폴더(`features/<도메인>`)에 있고 Vue는 그것을 부른다. import 제한 규칙으로 막을 수 있는 것은 막는다(Vue → DB·서버 코드 금지 등).

### R-5 성격과 도메인대로 폴더
- `core`: 도메인마다 폴더(예: 분배, 수입, 지출·카드, 구독, 통장·잔액, 달·기간·휴일, 흐름). `calc.ts` 한 파일은 없어진다.
- `apps/web`: `pages/`(라우트 하나에 하나), `components/`(공용 부품 `ui/`, 껍데기 `shell/`), `features/<도메인>/`(그 도메인의 화면 부품·composable·화면용 가공), `composables/`(도메인 없는 화면 상태), `i18n/<언어>/<도메인>.ts`, `styles/`.
- `apps/api`: `routes/`, `db/`, `mcp/`, `auth/`, 그리고 도메인별 처리.

### R-6 CSS는 성격별 파일
`styles/tailwind.css`(Tailwind와 테마), `styles/tokens.css`(색·크기 값, 라이트·다크), `styles/fonts.css`(글꼴), `styles/base.css`(문서 바탕). 한 파일에 몰지 않는다.

### R-7 문서와 도구가 새 구조를 따른다
AGENTS.md의 스택·명령·경로, `gates.yaml`의 명령, Dockerfile, compose, 시험 서버 스크립트(`scripts/test-server/*`), 릴리스 워크플로가 새 경로로 돈다. 기술 스택 줄에 Tailwind가 있다.

## 기초 설계
**D-1 작업공간.** `pnpm-workspace.yaml`의 `packages: [apps/*, packages/*]`. 패키지 이름 `@allot/core`, `@allot/web`, `@allot/api`. 의존성은 정확한 버전(`-E`), lock 파일 하나. 루트 `package.json`은 공통 도구(oxlint, oxfmt, typescript, playwright)와 전체를 도는 스크립트(`typecheck`, `build`, `test:unit`, `lint`, `format:check`)만 둔다.

**D-2 core는 순수.** 지금 `src/lib/calc.ts`·`money-flow.ts`·`home.ts` 등 서버도 쓰는 순수 계산과 `src/data/types.ts`가 `core`로 간다. Vue·브라우저·DB·`store` import 금지(lint). 화면만 쓰는 가공(표시용 문자열, 아이콘 고르기 등)은 `apps/web/features`로 간다.

**D-3 옮기는 순서.** 한 번에 옮기지 않는다. (1) 작업공간과 빈 패키지, (2) `core` 추출(서버·화면 import를 새 경로로), (3) `apps/api`로 서버 이동, (4) `apps/web`으로 화면 이동, (5) 큰 파일 쪼개기와 Vue에서 로직 빼기, (6) `max-lines`와 import 규칙을 게이트에. 단계마다 게이트(포맷·린트·타입·빌드·유효성·단위)가 통과한 커밋.

**D-4 시험.** 단위 시험은 시험하는 코드 옆 패키지로(`packages/core/tests`), API·E2E 시험은 루트 `tests/`에 그대로. `tests/validity.yaml`의 파일 경로는 옮긴 경로로 고친다(유효 조건 그대로).

## 사용자에게 물을 것
- **Q-1 파일 줄 수 상한.** 제안: 코드(`.ts`) 300줄, `.vue` 250줄, 빈 줄·주석 제외. 시험 파일은 500줄. 번역 데이터는 도메인별로 쪼개서 300줄 안. 답: "ts 300 · vue 250 (Recommended)" (2026-12-06).
- **Q-2 버전.** 0.1.10은 아직 진행 중이다. 제안: 0.1.10 안에서 한다(rc.3 전에). 다른 선택: 0.1.10을 먼저 내고 0.1.11 앞에 따로. 답: "0.1.10 안에서 (Recommended)" (2026-12-06).

## 범위 밖
- 화면 모양과 문구(Tailwind 전환과 설명 정리는 각자의 작업).
- 기능 추가, 계산 규칙, DB 스키마 변경.
- 패키지 배포(npm 공개)나 원격 빌드 캐시.
