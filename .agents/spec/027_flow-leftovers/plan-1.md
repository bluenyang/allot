---
spec: "027"
plan: 1
title: 통장 연결과 이름표 색
from: R-3, R-4, D-3, D-4, D-5
agreed: "2026-12-12 — 사용자: \"진행\""
---
# plan 1 — 통장 연결과 이름표 색 (PR 1)

## 바꿀 파일과 순서
단계마다 커밋 하나다.

1. **저장한 통장을 돌려받기 (D-4)**
   - `apps/web/src/lib/useEditor.ts`: `save`와 `run`이 저장된 행을 돌려준다.
   - `components/account/AccountDialog.vue`: `saved(row)`를 낸다.
   - `useAccountForm.ts`: 그 값을 넘긴다.
2. **통장 고르기 창을 일반 부품으로 (D-4)**
   - `components/flow/AccountPickDialog.vue`를 새로 만든다. 받는 것: 제목, 설명, 지금 값, `off` 목록과 그 까닭, 경고 줄. 내는 것: `pick(id)`, `newAccount`. 키트의 ChoiceCards와 Dialog를 쓴다.
   - `PickAccountDialog.vue`는 이 부품을 감싸는 얇은 부품이 된다. 대상 연결의 동작과 문구는 그대로다.
3. **월급 받는 통장 연결 (R-4)**
   - `flowMapCards.ts`: 이름 없는 급여 통장 카드의 이름은 `flow.payNameUnset`("급여 통장 · 미지정")이고, `dashed`다.
   - `BoxAccountActions.vue`: 그 카드를 고르면 "통장 연결"이 있다.
   - `useFlowDialogs.ts`, `FlowDialogs.vue`: "고르던 일"(`linkFor: { kind: 'pay' } | { kind: 'card', cardId }`)을 기억한다.
     - 고르면 `saveSettings({ payAccountId })`.
     - "+ 새 통장"이면 AccountDialog를 열고, `saved(row)`가 오면 같은 저장을 한다.
   - 경고 줄: 그 통장으로 보내는 대상이 있으면 이름을 들어 "연결이 풀려요"라고 한다. 분배 설정의 `payUnlinks`와 같은 계산이다.
4. **결제 통장 없는 카드의 지출 (R-4)**
   - `BoxOutgo.vue`: `noAccount` 줄에 "결제 통장 정하기"가 있다. 지출의 `cardId`는 `store.spendings`에서 찾는다.
     - 카드가 있으면 고르기 창을 열고, 저장은 `saveItem('cards', { ...card, accountId })`.
     - 카드가 없으면 "카드 고르기"로 지출 편집을 연다.
   - i18n: ko와 en.
5. **이름표 색: 저장 (R-3, D-3)**
   - `apps/api/src/db/schema/accounts.ts`: `bank_account.color`, `outgo_card.color`에 check(비움 또는 8가지 이름)를 둔다.
   - `pnpm db:generate --name tag_color`로 0071을 만든다. `pnpm check:migrations`를 돌린다.
   - `validation/accounts.ts`(enum), `ops/resources.ts`(저장 의미는 각 리소스의 `icon`과 같게).
   - `docs.ts`, MCP `write.ts`, 읽기 view(`views/accounts.ts`, `views/allocation.ts`), core 타입(`data/models/accounts.ts`), `i18n/*/pending.ts`의 필드 이름.
6. **이름표 색: 토큰과 고르기 (R-3, D-3)**
   - `styles/tokens.css`: 라이트와 다크에 `--tag-*`와 `--tag-*-bg`, `styles/tailwind.css`에 색 이름을 둔다.
   - 8가지 색 값은 대비를 재서 정하고, 계산값을 PR에 적는다.
   - `components/ui/TagColorPicker.vue`를 새로 만든다. 견본 8개와 "기본", radiogroup이다.
   - `AccountStepBasic.vue`와 `OutgoCardEditor.vue`의 아이콘 고르기 옆에 둔다.
   - 키트 갤러리에 견본을 넣는다.
7. **이름표 색: 흐름 지도 (R-3)**
   - `flowMapCards.ts`: 통장 카드와 사용자 지출 카드에 `tag`(색 이름)를 넣는다. 사용자 지출 카드는 고른 아이콘을 쓴다.
   - `flow-ribbons.ts`, `FlowCard.vue`: 아이콘 칸(옅은 바탕과 칠 글리프), 윗변 3px 띠. 고른 카드 테두리, 점선, 경고 모습이 색보다 앞선다.
   - `FlowMini.vue`, `useFlowMiniMaps.ts`: 머리 카드의 같은 표시.
8. **문서**: DESIGN.md(이름표 색은 뜻 색이 아니다, 카드의 아이콘 칸과 윗변만), ROADMAP의 0.2.1 줄.

## 위험
- **마이그레이션** (risk path): 칸 둘을 더하고 check 둘을 둔다. 기존 행은 비움이다. 리뷰 뒤 고친 곳은 다시 리뷰한다.
- **"고르던 일" 상태**: 창 셋(고르기, 통장 편집, 고르기 다시)이 겹친다. 닫기와 취소에서 상태가 남지 않게 한다. E2E로 확인한다.
- **월급 통장 지정의 부작용**: 대상 연결이 풀린다(S-30). 지금과 같은 결과지만 창에서 미리 알린다.
- **색과 뜻 색이 비슷해 보일 수 있음**: 사용자가 :15173에서 본다.

## 위협
- 색 칸에 아무 문자열을 넣는 것: enum과 DB check로 막는다. 화면은 이름을 토큰 클래스로만 바꾸므로 CSS 주입이 없다.
- 권한: 모든 저장은 지금처럼 `userScoped`다.

## 검증
- 게이트, `pnpm check:migrations`.
- API 확인 `tests/api/tag-color.mjs`(새 파일)
  - 통장과 지출 카드에 8가지와 비움을 저장하고 읽는다.
  - 목록 밖의 값과 대문자는 거부한다.
  - 저장 의미: 통장은 빠지면 그대로, 지출 카드는 빠지면 비움.
  - 다른 사용자와 섞이지 않는다.
- E2E (:15174): `tests/e2e/flow-link.spec.ts`, `tests/e2e/tag-color.spec.ts`
  - 미지정 급여 통장 카드: 점선과 이름, "통장 연결"로 기존 통장을 고르면 월급 통장이 된다. 원래 설정은 되돌린다.
  - "+ 새 통장"으로 만들면 바로 월급 통장이 된다.
  - 대상이 보내던 통장을 고를 때의 경고.
  - 결제 통장 없는 카드: 정하기와 새 통장, 카드 없는 지출의 "카드 고르기".
  - 대상 연결 창(감싸개)의 기존 동작.
  - 색: 고르고 지도와 휴대폰 머리 카드에 보임, 비우면 돌아옴, 지출 카드의 아이콘이 보임.
  - 입력 비교: 통장과 지출 카드의 예전 값(아이콘 포함)을 저장하고 다시 읽는다.
- E2E 전체 한 번. 모든 테스트에 validity 항목.

## 사람이 볼 점
- 8가지 이름표 색이 뜻 색(초록, 빨강, 주황 등)과 헷갈리지 않는지 (라이트, 다크).
- "급여 통장 · 미지정"과 점선이 눈에 띄는지, 연결 뒤 이름이 바로 바뀌는지.
