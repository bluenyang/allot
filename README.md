# Allot

> Self-hosted personal money management: split the monthly salary across accounts, track subscriptions and one-off payments, and see what is left each month. The documentation below is in Korean.

Allot은 **직접 서버에 띄워 쓰는 개인 재무 앱**이다. 통장 잔액을 맞추는 가계부가 아니라, 매달 들어올 돈과 나갈 돈을 정해 두고 월급을 어디로 얼마나 보낼지, 그러고 나면 얼마가 남는지(여유)를 보는 앱이다. 데이터는 내 서버의 PostgreSQL에만 있고, 계정은 관리자가 만든 사람만 쓸 수 있다(사용자마다 데이터가 따로 나뉜다). 혼자 또는 가족·지인 몇 명이 쓰는 규모를 위한 것이다.

## 할 수 있는 것

- **현황** — 이번 달 들어옴 − 보냄 − 빠짐 = 여유를 한눈에, 할 일(월급 적기, 확인할 것, AI 제안)과 다가오는 결제.
- **수입** — 월급과 정기 수입(매달·매년), 한 번 들어온 돈. 달마다 실제로 받은 금액을 적으면 그 달 계산이 따라온다.
- **흐름** — 월급이 어느 통장으로 얼마씩 가는지 그리는 흐름도. 보내는 금액은 고정 금액, "그 통장에서 나가는 만큼", 또는 여유 전부로 정하고, 구간(단계)마다 바꿀 수 있다. 통장·카드, 통장 사이 정기 이체, 이번 달만 조정.
- **지출** — 일반(일시불), 할부·나눠 내기(회차마다 날짜·금액·냄 표시, 중도 완납), 구독(플랜 전환 예약, 월간↔연간, 결제 수단). 원화와 외화, 환율 자동 갱신(선택).
- **생활 · 저축 · 투자** — 생활비 항목과 저축·투자 상품(= 통장)의 목록, 금액 또는 비율로 나누기, 잔액 기록과 12달 잔액 예상, 목표·연 납입 한도·만기.
- **일정** — 월급일·이체일·카드 결제일과 내 일정이 주말·공휴일 규칙으로 옮겨진 달력, 구독 결제와 할부 회차, 플랜 전환. 대한민국 공휴일이 들어 있고 내 규칙(음력 포함)을 더할 수 있다.
- **달의 기준** — 한 달을 1일~말일, 카드 집계 기간, 또는 월급일~다음 월급일 전날로 볼 수 있다.
- **변경 내역** — 모든 저장은 변경 묶음으로 남고 되돌릴 수 있다.
- **AI 연결** — MCP로 연결한 AI 앱이 데이터를 읽고 변경을 **제안**한다. 제안은 **대기 중인 변경**에서 내가 확인하기 전까지 아무것도 바꾸지 않는다.
- 한국어·영어 화면, 라이트·다크, 휴대폰 화면, CSV 내보내기, 검색과 알림.

## 운영 배포

필요한 것: Docker, PostgreSQL 16, 그리고 공개 주소라면 HTTPS를 끝내 주는 리버스 프록시(예시 compose는 Traefik을 쓴다).

```bash
git clone https://github.com/bluenyang/allot.git && cd allot
cp docker/.env.example docker/.env      # 값을 채운다 (항목마다 설명이 있다)
docker compose -f docker/compose.yaml up -d
```

이미지는 `ghcr.io/bluenyang/allot:<버전>`(정식 버전은 `latest`도, linux/amd64)이다. Node 프로세스 하나가 화면과 API를 포트 3000에서 서빙하고, **시작할 때 마이그레이션을 적용**한다. 컨테이너는 읽기 전용, Linux capability 없이 돈다.

### 꼭 정할 값 (`docker/.env`)

| 변수 | 뜻 |
|---|---|
| `DATABASE_URL` | PostgreSQL 접속 주소. 아래 "전용 DB 롤"의 롤로 |
| `BETTER_AUTH_SECRET` | 세션 서명 비밀값 (`openssl rand -base64 32`) |
| `BETTER_AUTH_URL` | 브라우저로 여는 실제 주소 (예: `https://allot.example.com`) |
| `TRUSTED_ORIGINS` | 같은 주소. 운영에서는 반드시 적는다 (쉼표로 여러 개) |
| `ALLOT_MASTER_KEY` | **암호화 마스터 키**(`openssl rand -base64 32`). 없거나 형식이 틀리면 앱이 이유를 출력하고 시작하지 않는다 |
| `ADMIN_EMAIL` | 첫 관리자의 이메일 (아래 "첫 관리자") |
| `ALLOT_HOST`, `TRAEFIK_*` | Traefik을 쓸 때 호스트 이름과 그 Traefik의 네트워크·엔트리포인트·인증서 리졸버 이름 |

- **Traefik 없이**: `docker/compose.yaml`의 주석대로 `networks`·`labels`를 지우고 `ports`를 연다. 다른 리버스 프록시 뒤라면 `APP_BIND=127.0.0.1`로 두고 `TRUSTED_PROXY_IP_HEADER`에 그 프록시가 덮어쓰는 헤더(예: `X-Real-IP`)를 적는다. 프록시 없이 직접 접속이면 `APP_BIND=0.0.0.0`으로 열고 `TRUSTED_PROXY_IP_HEADER`는 **비워 둔다**(헤더를 믿도록 한 채 포트를 열면 누구나 로그인 제한을 피할 수 있다).
- 선택 항목(변경 내역 보존 기간, 환율 자동 갱신, 만료 없는 API 키, OAuth, 모바일 앱 복귀 주소)은 `docker/.env.example`의 설명을 따른다.

### 전용 DB 롤

사용자 데이터는 앱의 조건과 PostgreSQL 행 수준 보안(RLS) 두 겹으로 나뉜다. RLS는 슈퍼유저나 `BYPASSRLS` 롤에는 적용되지 않으므로(앱이 그런 롤로 접속하면 시작할 때 경고를 남긴다) Allot 전용 롤과 데이터베이스를 둔다.

```sql
CREATE ROLE allot LOGIN PASSWORD '<password>' NOSUPERUSER NOBYPASSRLS NOCREATEROLE NOCREATEDB;
CREATE DATABASE allot OWNER allot;
```

### 암호화 키

외부 로그인 토큰과 관리 화면에서 넣은 client secret은 사용자마다의 데이터 키로 암호화되고, 데이터 키는 `ALLOT_MASTER_KEY`로 포장된다. 키는 **DB 백업과 다른 곳에** 보관한다. 금액·이름 같은 데이터는 암호화 대상이 아니라 키를 잃어도 남는다.

- 교체: 예전 키를 `ALLOT_MASTER_KEY_PREVIOUS`에, 새 키를 `ALLOT_MASTER_KEY`에 두고 컨테이너 안에서 `node dist-server/index.mjs keys:rotate`를 실행한 뒤 예전 키를 지운다.
- 분실: `node dist-server/index.mjs keys:forget-lost`로 열 수 없는 데이터 키를 버린다. 외부 로그인은 한 번 다시 하고, client secret은 관리 화면에서 다시 넣는다.

### 첫 관리자

가입은 기본으로 닫혀 있다. 첫 계정은 둘 중 하나로 만든다.

- **비밀번호 계정**: 이 저장소를 받은 컴퓨터에서 `DATABASE_URL`을 운영 DB로, `ADMIN_EMAIL`·`ADMIN_PASSWORD`를 정하고 `pnpm install && pnpm db:admin`을 실행한다(이미지에는 이 명령이 없다). 앱이 시작할 때 `ADMIN_EMAIL`의 계정은 관리자가 된다.
- **OIDC 계정**: `ADMIN_OIDC_SUBJECT`에 그 제공자에서의 subject를 적고 OIDC 로그인을 켜 두면, 그 계정의 첫 로그인이 관리자를 만든다.

그다음 계정은 관리자가 **관리 › 계정**에서 만들거나, 가입 정책으로 받는다.

### 업데이트

`docker/.env`의 `ALLOT_VERSION`을 새 버전으로 바꾸고 `docker compose -f docker/compose.yaml pull && docker compose -f docker/compose.yaml up -d`. 마이그레이션은 시작할 때 적용된다. **올리기 전에 DB를 백업한다** — 되돌릴 때 필요하고, 버전마다 주의할 점은 [`CHANGELOG.md`](CHANGELOG.md)에 있다. 하이픈이 붙은 버전(`0.1.10-rc.2`)은 프리릴리스라 `latest`가 아니다.

## 로그인 방식

비밀번호, 일반 OIDC(Dex·Authentik·Keycloak 등 표준 discovery + PKCE), GitHub, Google. 각각 **관리 › 로그인 방식**에서, 또는 env(`AUTH_<P>_*`, `docker/.env.example` 참고)로 켜고 끈다(env 값이 있으면 화면에서는 잠긴다). 제공자마다 가입 정책을 정한다: 관리자가 만든 계정만 / 승인 대기 / 규칙(이메일 목록, OIDC group, GitHub organization, Google 도메인). 콜백 주소는 `<BETTER_AUTH_URL>/api/auth/callback/<oidc|github|google>`. 관리자는 계정 정보만 다루고 다른 사람의 금융 데이터는 보지 못한다.

## AI 연결

Allot은 MCP 서버다(`https://<your-host>/mcp`). AI 앱이 내 수입·흐름·예산·통장·구독·일정·변경 내역을 읽고, 쓰기 권한이 있으면 변경을 제안한다. 제안은 내가 **대기 중인 변경**(또는 대화)에서 확인하기 전까지 아무것도 바꾸지 않으며, 적용된 제안은 변경 내역에 "AI · 이름"으로 남아 되돌릴 수 있다.

- **OAuth**: 관리 › 로그인 방식에서 "외부 앱이 OAuth로 연결하게 허용"을 켠다(서버 주소가 https여야 한다). 앱에 주소만 넣으면 Allot 로그인·동의 화면이 열린다.
- **API 키**: 설정 › AI·연동에서 만든다(이름·만료일·권한).

### 앱별 방법

- claude.ai, Claude Code, ChatGPT, Codex, Gemini CLI 등 앱마다의 단계와 복사할 명령은 앱 안의 **설정 › AI·연동 › 앱 연결**에 있다. 이 저장소는 Claude Code 플러그인 마켓플레이스이기도 하다(`/plugin marketplace add bluenyang/allot`). 도구 목록은 로그인 뒤 `/api/docs`에서 본다.

## 더 보기

- 버전별 계획: [`docs/ROADMAP.md`](docs/ROADMAP.md) · 릴리스마다 바뀐 것과 올릴 때 주의할 점: [`CHANGELOG.md`](CHANGELOG.md)
- 라이선스: [GNU AGPL v3.0 이상](LICENSE). 고친 Allot을 네트워크 서비스로 운영하면 그 소스를 사용자에게 공개해야 한다.
- 개발에 참여하려면: [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md)(개발 스택)와 [`AGENTS.md`](AGENTS.md)(규칙과 명령).
