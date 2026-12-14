---
id: "029"
slug: stale-balance-notice
version: 0.2.1
status: draft
intents: []
---
# 잔액 기록이 오래된 통장 알림

## 왜
0.2.1의 C 묶음이다. 0.1.10 계획 (7)에서 왔고, 0.2.0에서 빠졌다. 사용자 (2026-11-25, 0.1.10 계획, ROADMAP 기록): "a notice when an account's last balance record is older than a set number of days (default 35), and possibly a balance-record notice the day after a card's billing day for its paying account". 0.2.1의 순서는 사용자가 정했다 (2026-12-11: 흐름 → C 알림 → B AI 제안 → D 로그인 → E 문서).

Allot의 잔액은 사용자가 적은 잔액 기록과 그 뒤의 예측이다. 기록이 오래되면 예측이 실제와 멀어진다. 흐름의 통장 카드, 다음 결제일 비교(spec 027), 잔액 예측이 모두 그 기록에서 출발한다.

**지금 코드의 사실** (master `2b022ffd`에서 확인함)
- **알림**은 `buildNotices`(`packages/core/src/notices.ts:109`)가 상태에서 계산한다. 서버에 저장하지 않는다.
  - 종 알림(`apps/web/src/lib/notice-store.ts:21`)과 MCP `list_notifications`(`apps/api/src/mcp/views/notices.ts:86`)가 같은 함수를 읽는다.
  - 읽음 표시는 알림의 `id`로 남는다.
  - 묶음은 `pending`, `pay`, `budget`이다.
- **잔액 기록**은 `Balance { accountId, date, amount, deposit?, note? }`다 (`packages/core/src/data/models/accounts.ts:113`). `AccountState.balances`로 들어온다.
- **설정**에는 알림에 관한 값이 없다. 다가오는 결제 알림의 기간(3일)은 코드에 고정되어 있다.
- **설정 화면**의 "알림" 칸은 "곧"으로 비어 있다 (`apps/web/src/pages/Settings.vue:38`).
- spec 027의 다음 결제일 알림(`billShort`)은 잔액 기록이 있는 통장에만 뜬다. 사용자 (2026-12-13): "기록 없으면 알림 빼기".

**버린 대안.**
- **일수를 35일로 고정.** 계획은 "a set number of days"다. 사용자가 바꿀 수 있게 한다.
- **알림을 서버에 저장하고 보내기(메일, 푸시).** 지금 알림은 모두 계산이고, 보내는 기능은 0.5.0의 일이다.

## 요구
### R-1 오래된 잔액 기록 알림
- 통장의 마지막 잔액 기록 날짜가 오늘보다 N일 이상 지났으면 알림이 하나 뜬다. N의 기본값은 35다.
- 알림에는 통장 이름과 마지막 기록 날짜, 지난 날 수가 보인다. 누르면 그 통장의 잔액을 적는 곳이 열린다.
- 그 통장에 새 잔액을 적으면 알림이 사라진다.
- 같은 기록에 대해서는 같은 알림이다. 한 번 읽음으로 두면, 다른 기록이 생기기 전까지 읽음으로 남는다.
- 대상에서 빠지는 통장
  - 멈춘 통장(`stopFrom`이 오늘의 달 이전)
  - 잔액을 한 번도 적지 않은 통장 (Q-1). R-3도 같다.
- 종 알림과 MCP `list_notifications`에 같은 알림이 나온다.

### R-2 일수 설정
- 설정의 "알림" 칸이 열린다. "곧"을 떼고, "잔액 기록 알림" 일수 하나를 둔다.
- 기본값은 35다. 저장하면 종 알림과 MCP가 바로 그 값을 쓴다.
- 0 이상의 정수를 받는다. 0이면 잔액 기록 알림(R-1, R-3)을 모두 끈다 (Q-3. R-3까지 끄는 것은 PM 결정: 끄는 칸이 하나면 둘 다 꺼지는 것이 읽는 사람의 기대다).

### R-3 카드값이 나간 다음 날 알림 (Q-2)
- 카드 대금이 나간 다음 날, 그 카드의 결제 통장에 "잔액을 적어 주세요" 알림이 뜬다.
- 그날 이후의 잔액 기록이 있으면 뜨지 않는다.

## 기초 설계
**D-1 알림 종류 `balanceStale`.**
- 모양은 `{ kind: 'balanceStale', id: 'stale:<accountId>:<lastDate>', group: 'budget', path, accountId, name, lastDate, days }`다.
- `id`에 마지막 기록 날짜가 들어간다. 그래서 새 기록이 생기면 다른 알림이 되고, 옛 읽음 표시는 `keptMarks`가 버린다.
- `path`는 흐름에서 그 통장 시트를 여는 주소다. 계획에서 지금 있는 주소 규칙을 따른다.
- 계산은 `buildNotices` 안의 순수 함수 하나다. 오늘(사용자 시간대)과 마지막 기록 날짜의 달력 날 수 차이(`daysBetween`)를 쓴다.

**D-2 설정 `balanceStaleDays`.**
- `Settings`에 `balanceStaleDays?: number`를 둔다. 없으면 35다.
- DB는 settings 표에 정수 칸 하나다. 기본값은 35이고 마이그레이션 하나로 더한다(`pnpm db:generate`).
- API 설정 본문, MCP 설정 읽기, 변경 내역에 들어간다.
- `buildNotices`는 이 값을 설정에서 읽는다.

**D-3 알림 종류 `balanceAfterBill`.**
- 모양은 `{ kind: 'balanceAfterBill', id: 'afterbill:<accountId>:<billDate>', group: 'budget', … }`다.
- 대금일은 그 통장이 내는 카드들의 대금일(`cardBillsIn`)이다. 주말·휴일 규칙으로 옮긴 날을 쓴다.
- 알림은 대금일 다음 날부터, 그 통장에 대금일 이후의 기록이 생길 때까지 뜬다.
- 같은 통장에 `balanceStale`도 있으면 둘 다 보이지 않고 `balanceAfterBill`만 보인다.

## 사용자에게 물을 것
- **Q-1 잔액을 한 번도 적지 않은 통장도 알릴까?**
  - (가) 알리지 않는다. spec 027의 "기록 없으면 알림 빼기"와 같다.
  - (나) "잔액을 아직 적지 않았어요"로 알린다.
  - 제안: (가). 기록 없이 쓰는 통장(적금 등)이 매번 뜨면 알림이 소음이 된다.
  - 답: (가) (사용자, 2026-12-14: "알리지 마.")
- **Q-2 카드값이 나간 다음 날, 그 카드를 내는 통장에 "잔액을 적어 주세요" 알림도 띄울까?** (계획에 "possibly"로 적혀 있던 것)
  - (가) 넣는다 (R-3, D-3).
  - (나) 넣지 않는다. 35일 알림만 둔다.
  - 제안: (가). 대금이 나간 직후가 잔액을 맞추기 좋은 날이고, 다음 결제일 비교(spec 027)도 그 기록에서 출발한다.
  - 답: (가) (사용자, 2026-12-14: "ㅇㅇ")
- **Q-3 일수 칸이 받는 값.**
  - (가) 1일 이상의 정수. 0이면 이 알림을 끈다.
  - (나) 1일 이상의 정수만. 끄는 방법은 없다.
  - 제안: (가).
  - 답: (가) (사용자, 2026-12-14: "ㅇㅇ")

## 범위 밖
- 알림을 메일이나 푸시로 보내기 (0.5.0).
- 다가오는 결제 알림의 기간(3일)을 설정으로 바꾸기.
- 잔액 기록 화면 자체의 변경.
