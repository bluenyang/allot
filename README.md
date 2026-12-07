# Allot

> Self-hosted personal money management: split the monthly salary across accounts, track subscriptions and one-off payments, and see what is left each month. The documentation below is in Korean.

매달 들어올 돈과 나갈 돈(생활·구독·저축·투자·지출)을 정하고, 남는 돈(여유)을 어디에 둘지 보는 앱이다. 월급 분배, 통장과 카드, 구독, 일회성 지출, 플랜 전환 일정을 관리하고, 잔액 기록으로 앞으로의 잔액을 예상한다. 직접 띄워 쓰는 웹앱이며 관리자가 만든 계정 몇 개가 나눠 쓸 수 있다(데이터는 사용자마다 따로). AI 클라이언트는 MCP로 데이터를 읽고 변경을 제안할 수 있다.

Vue 3.5 + Vite 8 + TypeScript 6 + Tailwind CSS 4 / Hono API / PostgreSQL 16 (Drizzle ORM) / Better Auth(비밀번호·OIDC·GitHub·Google). 라이선스는 [AGPL-3.0-or-later](LICENSE).

- 버전별 계획: [`docs/ROADMAP.md`](docs/ROADMAP.md) · 릴리스마다 바뀐 것: [`CHANGELOG.md`](CHANGELOG.md) · 디자인 규칙: [`DESIGN.md`](DESIGN.md) · 개발 규칙: [`AGENTS.md`](AGENTS.md)

## 운영 배포

릴리스 이미지는 `ghcr.io/bluenyang/allot:<버전>`(정식 버전은 `latest`도, linux/amd64)이다. Node 프로세스 하나가 화면과 API를 포트 3000에서 함께 서빙하고, 시작할 때 마이그레이션을 적용한다. PostgreSQL 16은 따로 둔다.

```bash
cp docker/.env.example docker/.env     # 항목마다 설명이 있다
docker compose -f docker/compose.yaml up -d
```

- `docker/compose.yaml`은 이미 떠 있는 Traefik(docker provider) 뒤에 앱을 두는 예시다. 컨테이너는 읽기 전용, Linux capability 없이 돈다. Traefik이 없으면 파일의 주석대로 포트를 연다(`APP_BIND`, `APP_PORT`).
- 꼭 정할 것: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`(브라우저로 여는 실제 주소), `TRUSTED_ORIGINS`(같은 주소), `ALLOT_MASTER_KEY`(`openssl rand -base64 32`; 없으면 앱이 시작하지 않는다. DB 백업과 다른 곳에 보관한다).
- 첫 관리자: `ADMIN_EMAIL`의 계정(또는 `ADMIN_OIDC_SUBJECT`로 처음 로그인한 계정)이 관리자가 된다. 계정은 `DATABASE_URL`을 그 DB로 둔 체크아웃에서 `pnpm db:admin`으로 만든다. 가입은 기본으로 닫혀 있고, 로그인 방식과 가입 정책은 관리 › 로그인 방식에서 정한다.
- 로그인 시도 제한은 클라이언트 IP로 센다. 리버스 프록시 뒤에서는 `TRUSTED_PROXY_IP_HEADER`에 프록시가 덮어쓰는 헤더(Traefik: `X-Real-IP`)를 적고 앱 포트는 열지 않는다. 직접 접속이면 포트를 열고 그 변수는 비워 둔다.
- DB는 Allot 전용 롤로 쓴다(`CREATE ROLE allot LOGIN PASSWORD '…' NOSUPERUSER NOBYPASSRLS; CREATE DATABASE allot OWNER allot;`). 사용자 데이터는 앱의 조건과 PostgreSQL 행 수준 보안 두 겹으로 나뉘는데, 슈퍼유저나 `BYPASSRLS` 롤에는 RLS가 걸리지 않는다.
- 암호화 키 교체·분실: `ALLOT_MASTER_KEY_PREVIOUS`에 예전 키를 두고 `node dist-server/index.mjs keys:rotate`; 영영 잃었으면 `keys:forget-lost`(외부 로그인 토큰과 화면에서 넣은 client secret만 비워진다. 금액·이름은 암호화 대상이 아니다).
- 그 밖의 선택 항목(환율 자동 갱신 `ALLOT_FX_URL`·`ALLOT_FX_REFRESH`, 변경 내역 보존 `CHANGE_LOG_RETENTION_DAYS`, 만료 없는 API 키 `ALLOT_API_KEY_NO_EXPIRY`, 모바일 앱 복귀 주소 `ALLOT_APP_RETURN_URLS`, OAuth `ALLOT_OAUTH_ENABLED`)은 `docker/.env.example`의 설명을 따른다.

## 개발 스택 (Docker)

```bash
cp docker/.env.example docker/.env.dev           # 테스트 값으로 채운다
docker compose -f docker/compose.dev.yaml build  # node·pnpm 이미지 (처음 한 번)
bash scripts/test-server/stage.sh [<커밋>]       # 그 커밋을 빌드해 :15173에 올린다 (기본 origin/master)
docker compose -f docker/compose.dev.yaml exec api pnpm db:admin   # 관리자 계정
```

- 서비스: `web`(빌드한 화면, 15173을 LAN에 공개), `api`, `db`(PostgreSQL 16), `dex`(테스트용 OIDC, 사용자는 `docker/dex/config.yaml`). 밖으로 열리는 포트는 15173 하나다.
- `stage.sh`는 작업 트리가 아니라 커밋 하나를 `git archive`로 꺼내 `~/.local/share/allot/staging/<sha>/`에서 빌드하고, DB를 `.loctx/backup/`에 백업한 뒤 api·web을 다시 띄운다. 체크아웃을 고쳐도 :15173은 그대로다.
- `BETTER_AUTH_URL`은 이 컴퓨터의 LAN 주소(`http://<IP>:15173`)로 둔다. Dex의 issuer가 그 주소 + `/dex`라서 `localhost`면 api가 Dex에 닿지 못한다.
- `pnpm db:seed [파일]`은 데이터 파일(로컬 전용)을 id 기준으로 upsert하고 로그인 계정을 만든다. `--replace-admin <예전 이메일>`로 관리자 이메일을 바꾼다.
- 호스트에서 직접 돌리려면 `pnpm dev`(Vite, `/api`는 localhost:3000으로)와 `pnpm dev:api`(`DATABASE_URL` 등 env 필요).

## 명령

패키지 매니저는 **pnpm**(`packageManager`가 정한 버전으로 자동 전환, Node ≥ 24).

```bash
pnpm install            # 의존성 + git 훅(lefthook)
pnpm format:check / lint / typecheck / build / test:validity / test:unit   # 게이트 (커밋·푸시 훅이 이 순서로 돈다)
pnpm e2e                # Playwright E2E — BASE, ADMIN_EMAIL, ADMIN_PASSWORD로 떠 있는 서버를 가리킨다
pnpm build:server       # API 번들 → apps/api/dist-server/
pnpm db:generate        # 스키마 변경 → apps/api/drizzle/ 마이그레이션
pnpm check:migrations   # 스키마와 마이그레이션이 맞는지
```

E2E와 `tests/api/*`는 계정 데이터를 만들고 지운다. 실제 데이터가 있는 서버가 아니라 버려도 되는 서버(다른 DB)에서 돌린다. 그런 서버를 띄우는 스크립트는 `scripts/test-server/`에 있다(`README.md` 참고). DB에 직접 쓰는 검사는 `bash scripts/test-server/disposable.sh <로그 이름> <명령…>`이 일회용 PostgreSQL과 API를 띄워 돌린다.

## AI 연결

Allot은 MCP 서버다(`https://<your-host>/mcp`, Streamable HTTP). AI 앱이 월급 분배·수입·예산·통장·구독·일정·변경 내역을 읽고, 쓰기 권한이 있으면 변경을 **제안**한다. 제안은 사용자가 확인하기 전에는 아무것도 바꾸지 않는다.

- 연결 방법 둘: **OAuth**(관리 › 로그인 방식에서 "외부 앱이 OAuth로 연결하게 허용"을 켠다; 서버 주소가 https여야 한다) 또는 **API 키**(설정 › AI·연동에서 만든다). 권한은 읽기 / 쓰기 제안·화면에서 확인 / 쓰기 제안·대화에서 확인 셋 중 하나다.
- 앱별 방법(claude.ai, Claude Code, ChatGPT, Codex, Gemini CLI, Antigravity)은 앱 안의 **설정 › AI·연동 › 앱 연결**에 서버 주소가 채워진 명령으로 나온다. 이 저장소는 Claude Code 플러그인 마켓플레이스(`/plugin marketplace add bluenyang/allot`)이고, `skills/`의 스킬 7개(월초 점검, 급여 정산, 월말 정산, 구독 최적화, 영수증 분석, 소비·지출 계획, 자산관리)를 담는다.
- 쓰기 제안은 대기 중인 변경 화면(또는 대화)에서 확인하며, 적용된 제안은 변경 내역에 "AI · 이름"으로 남아 되돌릴 수 있다. 도구 목록과 요청 형식은 앱의 `/api/docs`에 있다.

## 구조

- `packages/core` — 순수 계산과 공유 타입(`@allot/core`). `apps/web` — Vue 화면(`src/pages`, `src/features`, 공통 부품 `src/components/ui`, 상태 `src/lib/store.ts`). `apps/api` — Hono API, Better Auth, MCP(`src/mcp`), Drizzle 스키마와 마이그레이션(`drizzle/`).
- `tests/` — 단위(`unit`, 계산은 `packages/core/tests`), API 검사(`api`), E2E(`e2e`), 모든 테스트의 유효 조건 `validity.yaml`.
- `scripts/` — `test-server/`(스테이징·시험 서버), `check-run.sh`(증거 로그), `guard-*.mjs`(에이전트 명령 guard).
