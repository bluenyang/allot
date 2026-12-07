---
spec: "025"
plan: 1
title: 고정 헤더와 메뉴만 남은 사이드바
from: R-1, R-2, R-3, R-4, R-5, R-6, R-7, R-8, D-1, D-2, D-3, D-4, D-5, D-6
agreed: { at: 2026-12-07, words: "계획은 승인함" }
---
# plan 1 — 고정 헤더와 메뉴만 남은 사이드바

브랜치 `feat/fixed-header`(`feat/0.1.10-rc3`에서 나옴) → PR은 `feat/0.1.10-rc3`로. 단계마다 :15183(hot-reload, API는 :15174)에서 화면을 보고, 테스트는 :15174에서만 돌린다.

## 바꿀 파일과 순서
1. **키트: 메뉴와 아이콘** (D-1, D-4)
   - `apps/web/src/components/ui/Menu.vue`(새 파일): 버튼 슬롯 + `role="menu"` 목록, 칸은 `RouterLink`(`role="menuitem"`).
     - 뜨는 자리·바깥 누름·휠로 닫기는 `Dropdown.vue`처럼 `float.ts`의 `place`로 하고, 오른쪽 끝 맞춤을 고를 수 있게 한다.
     - 키: Enter·Space·↓로 열고 첫 칸에 초점, ↓↑·Home·End로 이동, Esc·Tab으로 닫고 버튼에 초점.
   - `components/ui/icons.ts`: 위아래 화살표 `chev-ud`. 전환기 타일은 있는 `layers`를 쓴다.
2. **데이터와 글** (D-3, D-5)
   - `components/shell/menu.ts`: `ShellUser`에 `email`(`/api/me`가 이미 줌). `App.vue`가 채운다.
   - `i18n/ko/shell.ts`·`i18n/en/shell.ts`: 계정 메뉴 이름("계정 메뉴"), 전환기 이름 "내 워크스페이스"/"My workspace"와 작은 글 "개인"/"Personal", 전환기 말풍선 "워크스페이스 · 준비 중". 로그인·보안 칸은 `settings.tabs.security`를 그대로 쓴다.
3. **헤더 부품** (R-1~R-3, D-1)
   - `components/shell/TopBar.vue`: 왼쪽 검색 칸(지금 사이드바의 것을 옮김: 이름·Ctrl K 표시·`search` emit), 오른쪽 `NoticeBell`, `AccountMenu`, 로그아웃 `IconButton`(icon `logout`, 말풍선·이름 "로그아웃").
   - `components/shell/AccountMenu.vue`: 머리글자 동그라미 + 이름 버튼 → `Menu`. 메뉴 머리는 이름·이메일(이름과 다를 때)·역할. 칸은 로그인·보안(`/settings/security`)과 관리(`user.admin`일 때만, `/admin`). 로그아웃은 넣지 않는다.
4. **자리** (R-1, D-2)
   - `App.vue`: 오른쪽 기둥 맨 위에 `TopBar`. 높이 56px, 카드 바탕, 아래 선, `sticky top-0`, 창·말풍선보다 낮은 z. 760px 이하에서는 숨김(`PhoneHead`가 맡음). `Sidebar`에서 `user`·`logout`·`search`·`notices` 연결을 빼고 `TopBar`에 단다.
   - 내용 칸에서 `sticky top-3`인 것(`components/ui/SectionNav.vue` — 설정·관리의 칸 메뉴)이 헤더 밑으로 숨지 않게 데스크톱에서 헤더 높이만큼 내린다.
5. **사이드바** (R-4~R-6, D-3, Q-2)
   - `components/shell/Sidebar.vue`: 검색·알림 줄, 관리, 사용자 칸(이름·역할·로그아웃)을 뺀다. `user` prop과 `logout`·`search`·`notices` emit을 없앤다. 로고 줄은 56px 높이에 헤더와 같은 아래 선. 아래쪽은 테마 스위치 → 설정 → 맨 아래 `WorkspaceSwitcher`. 폭 손잡이·접기는 그대로.
   - `features/shell/components/SidebarFolded.vue`: 검색·알림·관리·머리글자를 빼고, 설정 아래에 접힌 전환기 타일. 로고 줄도 56px·같은 선.
   - `components/shell/WorkspaceSwitcher.vue`(`folded` 하나로 두 모양): 펼침 — `layers` 타일, 두 줄 글(이름, 작은 글 "개인"), `준비 중` 배지, `chev-ud`. `aria-disabled="true"`, 흐림, 이름에 "· 준비 중". 접힘 — 타일만, 말풍선 "워크스페이스 · 준비 중".
6. **키트 갤러리** (R-8)
   - `pages/kit-gallery/KitFrames.vue`: 셸 칸에 헤더(계정 메뉴를 연 모습 포함)와 전환기가 있는 사이드바(펼침·접힘). `Menu`를 키트 칸에 하나 둔다.
7. **시험** (D-6)
   - `tests/e2e/shell-header.spec.ts`(새 파일, 1440px):
     - 헤더에 검색 칸·알림 종·계정 버튼·로그아웃 버튼이 있고, 사이드바(`aside[data-testid="side"]`) 안에는 검색·알림·관리·로그아웃이 없다.
     - 계정 메뉴를 키보드로 열고 로그인·보안 → `/settings/security`, 다시 열어 관리 → `/admin`(관리자 계정).
     - 전환기는 `aria-disabled`이고 눌러도 아무 데도 가지 않는다. 접힌 사이드바에서도 같은 것.
     - 화면을 내려도 헤더가 맨 위에 있다.
   - `tests/validity.yaml`에 그 항목들(`spec: "025"`).
   - 지금 있는 `shell-restored.spec.ts`(검색·알림을 버튼 이름으로 찾음), `router.spec.ts`·`helpers.ts`의 `menu()`(사이드바 메뉴 링크)는 고치지 않고 통과해야 한다.

## 위험
- **sticky 겹침**: 헤더가 붙으면 `sticky top-3`인 칸 메뉴가 헤더 밑으로 들어간다. → 설정·관리 화면을 내려 보며 확인하고, E2E에서 헤더가 칸 메뉴를 가리지 않는지 본다.
- **층 순서**: 헤더가 창(Dialog)·말풍선·드롭다운·날짜 팝업 위에 올라오면 그것들이 잘린다. → 헤더의 z를 그들보다 낮게, 헤더 바로 아래에서 여는 드롭다운(월 버튼 등)을 :15183에서 열어 본다.
- **사이드바 높이**: 사이드바가 `sticky top-0 h-100vh`라, 로고 줄을 56px로 바꾸면 메뉴가 길 때 아래쪽(테마·설정·전환기)이 밀린다. → 900px 높이에서 메뉴가 안쪽 스크롤로 남는지 본다.
- **E2E의 이름 찾기**: 사이드바 링크 이름으로 찾는 시험(`menu()`, `router.spec.ts`)이 많다. 관리는 이제 사이드바에 없으므로 '관리' 링크를 사이드바에서 찾는 시험이 있으면 깨진다(지금 찾은 것은 없음, 모두 `page.goto('/admin')`). → 바뀐 화면의 E2E와 셸 E2E를 돌려 확인.
- **휴대폰**: 헤더를 760px 이하에서 숨기지 않으면 `PhoneHead`와 두 줄이 된다. → 390px에서 본다.

## 위협
- 관리 칸은 `user.admin`일 때만 보이지만, 그것은 화면의 일이고 막는 것은 서버다. `/admin`과 관리 API의 권한 검사는 바꾸지 않는다. 일반 계정으로 메뉴에 관리가 없는지 E2E로 본다.
- 이메일을 메뉴에 보이는 것은 그 사람 자신의 것(`/api/me`)뿐이다. 새 API나 새 필드를 만들지 않는다.
- 로그아웃은 지금과 같은 `authClient.signOut()`. 새 경로 없음.

## 검증
- 게이트: `pnpm format:check` · `lint` · `typecheck` · `build` · `test:validity` · `test:unit`(커밋 때 hook).
- :15174에서 `scripts/check-run.sh`로: `pnpm test:validity` → 새 `shell-header.spec.ts`, `shell-restored.spec.ts`, `router.spec.ts`. 통과 = 모두 pass. 원본 로그는 `.loctx/reports/0.1.10-rc.3/`.
- 화면: :15183에서 1440·1024·761·760·390px, 밝은·어두운, 펼침·접힘, 관리자·일반 계정. 사용자의 할 일(검색 열기, 알림 열기, 로그인·보안으로 가기, 관리로 가기, 로그아웃)을 끝까지 해 본다.
- 전체 E2E는 rc.3 마무리 때 한 번.

## 사람이 볼 점
- 헤더와 사이드바 로고 줄이 한 줄로 이어 보이는지(Q-2, "일단 맞춰봐").
- 전환기 두 줄(이름 + "개인")과 준비 중 배지의 모양, 흐린 정도.
- 계정 메뉴에 무엇이 있는지(이름·이메일·역할, 로그인·보안, 관리), 로그아웃 버튼이 늘 보이는지.
- 휴대폰은 바꾸지 않았다 — 이 작업 뒤에 보고 정하기로 함.
