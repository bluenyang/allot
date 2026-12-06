---
spec: "024"
plan: 1
title: 작업공간과 세 패키지로 옮기기 (내용은 그대로)
from: R-1, R-2, R-6, R-7, D-1, D-2, D-3, D-4
agreed: { at: 2026-12-06, words: "진행해" }
---
# plan 1 — 작업공간과 세 패키지로 옮기기

파일을 옮기고 import 경로만 고친다. 코드 내용, 계산, 화면, API, DB는 바꾸지 않는다. 큰 파일 쪼개기는 plan 2.

브랜치: #81이 rc.3 브랜치에 병합된 뒤(2026-12-06), `feat/0.1.10-rc3`에서 `refactor/monorepo`를 연다. PR의 base는 `feat/0.1.10-rc3`(rc.3 안에서 한다 — 사용자 2026-12-06). 사용자는 Rebase and merge로 병합하므로 revert·cherry-pick 없이 리베이스가 깨끗한 커밋으로 쌓는다.

## 바꿀 파일과 순서
1. **작업공간** (D-1)
   - `pnpm-workspace.yaml`에 `packages: [apps/*, packages/*]`. 지금 있는 `allowBuilds`, `minimumReleaseAge` 설정은 그대로 둔다.
   - 빈 `packages/core`, `apps/web`, `apps/api`에 각자 `package.json`(`@allot/core`, `@allot/web`, `@allot/api`)과 `tsconfig.json`을 둔다.
   - 루트 `package.json`에는 공통 도구와 전체를 도는 스크립트만 남긴다(`pnpm -r`).
   - lock 파일은 하나다. `pnpm install --frozen-lockfile`이 통과해야 한다.
2. **core 추출** (D-2)
   - `src/lib`에서 서버도 쓰는 순수 코드를 `packages/core/src`로 옮긴다: `calc.ts`, `money-flow.ts`, `home.ts`, `home-lists.ts`, 날짜·달·휴일, 지출 규칙, `trend.ts` 등. 이 단계에서는 파일 하나를 그대로 옮기고 쪼개지 않는다.
   - `src/data`(타입, 기본값)도 core로 옮긴다.
   - 화면과 서버의 import를 `@allot/core`로 바꾼다.
   - core가 Vue, 브라우저, DB, `store`를 가져오면 lint로 막는다(`no-restricted-imports`).
3. **apps/api**
   - `server/` → `apps/api/src`, `drizzle/`, `drizzle.config.ts` → `apps/api`.
   - `build:server`(esbuild), `dev:api`, `db:*` 스크립트를 새 경로로 바꾼다.
4. **apps/web**
   - `src/`(core로 간 것 빼고), `index.html`, `vite.config.ts`, `public/` → `apps/web`.
   - `src/styles/*`는 `apps/web/src/styles/`로 간다(R-6). Tailwind의 `@source`와 oxfmt의 `sortTailwindcss.stylesheet` 경로도 고친다.
5. **도구와 문서** (R-7)
   - `Dockerfile`: 작업공간 설치, 두 앱 빌드. 이미지 안 경로(`dist`, `dist-server`, `drizzle`, `skills`)는 바뀌지 않게 복사한다.
   - `docker/compose.dev.yaml`의 마운트·명령, `scripts/test-server/*`(stage, up, disposable), `.github/workflows/release.yml`, `playwright.config.ts`, `lefthook.yml`(필요하면).
   - `.agents/harness/gates.yaml`의 명령: 루트 스크립트 이름이 같으면 그대로 둔다. 바뀌면 `config(gates)` 커밋을 따로 한다.
   - AGENTS.md: 경로, 명령, `server/ → src/lib` 규칙을 `apps/* → @allot/core`로 바꾼다.
6. **시험 경로** (D-4)
   - 단위 시험 중 core를 시험하는 것은 `packages/core/tests`로 옮긴다.
   - API·E2E 시험은 루트 `tests/`에 둔다. `tests/validity.yaml`의 `file`, `valid_while.file` 경로를 옮긴 경로로 바꾼다(조건은 그대로).

각 단계는 커밋 하나 이상이다. 단계마다 게이트(포맷, 린트, 타입, 빌드, 유효성, 단위)가 통과해야 한다. Sonnet 한 명이 단계 순서대로 한다. 같은 파일을 동시에 고치지 않도록 병렬로 돌리지 않는다.

## 위험
- **import 경로 누락**: 빌드나 타입 검사가 깨진다. 게이트에서 바로 드러난다.
- **운영 이미지 경로가 바뀌어 안 뜨는 것**: `docker build -t allot:test .` 후 :15174에서 `/healthz`, 로그인, `tests/api/oauth.mjs`로 확인한다.
- **스테이징 스크립트(`stage.sh`)가 새 구조를 모름**: :15173 갱신 전에 :15174로 같은 빌드를 시험한다. :15173은 실제 데이터라 시험하지 않는다.
- **마이그레이션 경로 변경으로 적용이 안 되거나 두 번 되는 것**: `pnpm check:migrations`, 그리고 :15174의 기존 DB에 새 이미지로 시작해서 확인한다.
- **E2E·API 시험이 옛 경로를 읽는 것**: 전체 E2E 한 번과 API 시험(`crud`, `oauth`)을 돌린다.
- **Tailwind가 클래스를 못 찾아 스타일이 빠지는 것**: `@source` 경로를 확인하고, Tailwind 전환 때 찍은 화면과 같은 장면을 다시 찍어 비교한다(차이 0이어야 함).

## 위협
- 운영 이미지에 시험·스크립트·`.loctx`가 들어가는 것: Dockerfile의 COPY 대상을 확인한다. `.dockerignore`도 새 경로에 맞게 고친다.
- 의존성을 옮기며 버전이 바뀌는 것: 정확한 버전을 유지하고, lock diff에 새 버전이 없는지 본다.

## 검증
모두 `scripts/check-run.sh`로 돌리고, 로그는 `.loctx/reports/0.1.10/monorepo/`에 둔다.
- `pnpm install --frozen-lockfile`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm build`, `pnpm build:server`, `pnpm test:validity`, `pnpm test:unit`, `pnpm check:migrations`
- `docker build -t allot:test .` → :15174에서 시작 → `/healthz`, `node tests/api/crud.mjs create|verify|cleanup`, `node tests/api/oauth.mjs`
- 전체 E2E 한 번(:15174), 화면 비교(Tailwind 때 장면, 차이 0)
- 통과 기준: 모두 exit 0, E2E 실패 0. 알려진 실패 목록은 비어 있다.

## 사람이 볼 점
- 폴더 구조: `packages/core`, `apps/web`, `apps/api`.
- :15173이 새 빌드로 똑같이 뜨는지(실제 데이터 화면).
- 이 단계에서는 파일 내용이 그대로라 큰 파일이 남아 있습니다. 쪼개기는 plan 2입니다.
