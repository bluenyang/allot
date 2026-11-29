# Allot design system

The rules the screens follow, from 0.1.10 (spec 019, the redesign). Tokens live in `src/style.css`; the dark colours of
the user's theme are derived in `src/lib/theme.ts` (`derive`, `lift`) and checked by `tests/unit/theme.test.ts` and
`tests/contrast.mjs`. The shared view parts are in `src/components/ui/`; the developer screen (`/dev`, tab '공통 부품')
shows each of them with sample values.

## The user's rules (every screen)

These were set while the screens were drawn (intent 019, "모든 화면"). A change that breaks one is a bug.

1. **Controls never move.** When a state changes — a tab, a segment, a chosen card, a month step, a hint that appears —
   every button and switch stays where it was. Hints and second lines take a fixed slot or wrap below; they never push
   a control.
2. **One way to draw a chart**: a legend and the drawn tooltip (hover and keyboard focus). No text inside some
   segments only.
3. **One colour per meaning, everywhere** (the meaning tokens below). The brand green is for buttons and selection
   only.
4. **Real icons**, never first-letter tiles. Prefer an icon to a word when the meaning is clear (a download icon and
   "CSV", a pencil for 고치기).
5. **Icon buttons**: an `aria-label`, the drawn tooltip (never the browser `title`), and one or two cues that it can be
   pressed (a round background on hover, the colour).
6. **Nothing is cut**: amounts and names are never cut or ellipsised; a second line wraps.
7. **The subject of the screen is on the first screen** at 1519×798. The info box on the right shows only; every form
   opens in a big dialog (a bottom sheet on a phone).
8. **Drawn pickers**: no native `select`, `date` or `month` input (dropdown, month field, date field).
9. **Tabs** are underline tabs, 42px, outside the cards; segments and chips as the kit has them.
10. **No lost inputs**: a redrawn input accepts and stores every value the old one did (an E2E saves an old value and
    reads it back).

## Tokens

Light is the base; dark overrides the same names. The two dark blocks in `style.css` (the media query and
`[data-theme="dark"]`) stay identical.

### Grounds, lines, ink

| token | light | dark | use |
|---|---|---|---|
| `--bg` | #F5F6F5 | #0F1011 | page ground |
| `--surface` | #FFFFFF | #17181A | cards, dialogs, sidebar |
| `--surface-2` | #F9FAF9 | #1D1F21 | hover, table head, footers |
| `--panel` | #FBFCFB | #141517 | the info box, list toolbars |
| `--fill` / `--divider` | #EEF0EF | #232528 | seg track, counts, thin row lines |
| `--input` | #FFFFFF | #111213 | input ground |
| `--border` / `--border-strong` | #E2E5E3 / #CBD0CD | #2B2D31 / #3A3D42 | card lines / control borders |
| `--text` / `--text-2` | #16201B / #2F3A35 | #ECEDEE / #C9CBCE | amounts and body / labels |
| `--muted` / `--subtle` | #47534D / #5F6B65 | #A0A3A8 / #8B8F95 | names, legends / hints, second lines |
| `--off` | #8A948F | #8E939A | cancelled rows only (the row also carries its marker) |
| `--ib-hover` / `--ib-active` | #E9ECEA / #DDE2DF | #2B2D31 / #34363B | icon button hover / press |
| `--tip-bg` / `--tip-ink` | #16201B / #FFFFFF | #34363B / #ECEDEE | tooltip, toast |

### Brand (theme)

Set in Settings › 테마; these are the defaults. `--primary` is the user's main colour: buttons, selection, focus ring,
links. It never stands for a meaning. `--accent` stays for the few older signal spots that have not been redrawn yet.

| token | light | dark |
|---|---|---|
| `--primary` / `--primary-text` | #14705A | #2FBC9A |
| `--primary-ink` | #FFFFFF | #0C0D0E |
| `--primary-soft` | #E8F1EF | #1B322E |
| `--primary-hover` | #105B49 | #63CDB3 |
| `--accent` / `--accent-text` / `--accent-soft` | #E0670E / #9D480A / #FBEDE2 | #ED7B26 / #ED7B26 / #39281C |

The dark brand comes from the light choice through `lift(hex, L, S)` in `src/lib/theme.ts`: primary `lift(P, .46, .60)`,
accent `lift(A, .54, .85)`; soft = `mix(g, surface, .84)`, hover = `mix(g, white, .25)`. A colour that falls short of
4.5:1 is lightened until it passes; the defaults must derive exactly the values above (a unit test holds that).

### Meaning colours (not themed)

Each meaning has three tokens: the mark (`--x`: bar, ribbon, dot), the ink (`--x-text`: text, icon) and the pale ground
(`--x-soft`). `src/components/ui/tone.ts` names them (`Tone`).

| meaning | token | light mark · ink · pale | dark mark · ink · pale |
|---|---|---|---|
| 들어옴 · income | `--in` | #1E9E6A · #0B6B47 · #E3F4EC | #2AAA74 · #5FD3A2 · #15291F |
| 보냄 · transfer | `--out` | #2A78D6 · #1D5AA6 · #E5EEFA | #4A8BE3 · #86B6F2 · #172234 |
| 지출 · 빠짐 | `--spend` | #E8642E · #A8441A · #FCEBE3 | #E06A32 · #F7A07A · #2E1D16 |
| 여유 | `--rest` | #6A55DB · #4C3BB8 · #EEEBFC | #9479EE · #B2A6F7 · #221E38 |
| 경고 | `--warn` | #D93A3A · #B42318 · #FDECEA | #DE4048 · #F08C82 · #361E1C |
| 생활 | `--living` | #0A8FA3 · #076B7A · #E0F2F5 | #18A5B9 · #5CCBDB · #12282C |
| 저축 | `--saving` | #B93E8C · #962E70 · #F8E8F2 | #D45CB2 · #EC93CA · #2D1A26 |
| 투자 | `--invest` | #B98400 · #7A5700 · #F8EFD3 | #BA8C10 · #E3BC55 · #29230F |
| 잔액 · 없음 | `--bal` | #7A8681 · #47534D · #EEF0EF | #959AA1 · #A0A3A8 · #232528 |

An allocation target takes the colour of its kind (`src/lib/home.ts` `KIND_TONE`): living → 생활, subscriptions →
지출, fixed / saving → 저축, invest → 투자, remainder → 여유. Saturday `--sat` and Sunday `--sun` stay for dates.
Every ink passes 4.5:1 on the card and on its own pale; every mark passes 3:1 on the card (`tests/contrast.mjs`).

### Shape, shadow, spacing

- Radius: 2–3 tags and counts · 4 buttons, inputs (`--r-ctl`) · 6 cards (`--r-card`) · 8 tiles, notes · 10 dialogs,
  KPI tiles, popovers (`--r-pop`) · 12 month and date cards, top of a phone sheet · 50% icon buttons, KPI icons. The
  theme's 모서리 setting changes `--r-ctl` and `--r-card`.
- Shadows: `--shadow-hero` (the first card of a page), `--shadow-tip`, `--shadow-menu` (popovers), `--shadow-pop`
  (dialogs), `--shadow-toast`, `--backdrop` behind a dialog. Dark values are about twice as strong.
- Spacing: 4-unit steps; 10 between KPI tiles, 12 header rows, 16 card padding, 20 between columns, 24 dialog sides,
  32 page sides (content at most 1240px wide).

### Type

UI font **Pretendard** (variable woff2, SIL OFL, served by the app itself — no outside font request), then
`'Noto Sans KR', 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui`; mono IBM Plex Mono for codes. 14px / 1.5 /
−0.005em. Every amount and date has `.num` (tabular figures).

| role | size · weight |
|---|---|
| page title `h1` | 20 · 700 · −0.02em |
| dialog title | 19 · 700 |
| info box title | 16 · 700 |
| card title, tab | 15 · 600–700 |
| big amount (KPI, list row) | 20 · 800 · −0.02em (17 on a phone) |
| dialog body, input | 15 (inputs 44px tall in a dialog) |
| body | 14 |
| name in a list | 14 · 600 · `--muted` — names are smaller and greyer than amounts |
| legend | 13 · `--muted` |
| label, hint, second line | 12 (labels 600) |
| difference line | 11 · 600 |

Numbers: `₩3,200,000`; negative `−₩278,250` (U+2212); differences always signed (`+600`, `−600`, `±₩0`).

## Icons

`Icon.vue` draws by name from `src/lib/icons.ts`: the 39 names the app used before 0.1.10 (stroke 1.75), the kit's
names (Lucide paths, ISC, stroke 2; `k-` prefix where an old name is taken), the 39 picker icons (`PICKER_ICONS`) and
the menu icons `m-*` (stroke 1.75). 18px by default; 16 in buttons and fields; 20 in list tiles. An icon is always
decorative: the control around it carries the name.

## Components

Interactive parts are built on Reka UI (headless, keyboard and ARIA); their look is only these tokens. Keep each
component's props and events when its inside changes.

| part | file | what |
|---|---|---|
| Tooltip | `ui/Tooltip.vue` + `v-tip` (`src/lib/tooltip.ts`) | one bubble for the app: hover and keyboard focus, hides on leave, blur, press and Escape (Escape never reaches a dialog under it); `aria-describedby` while shown unless the name says the same |
| Icon button | `ui/IconButton.vue` (`.ib`) | 36px round (32 `sm`, 40 in a dialog); `aria-label` = tooltip; variants `pri`, `danger`, `on` |
| Buttons | `.btn` `.pri` `.ghost` `.sm` `.bad` | 36px (40 in a dialog); one primary per view |
| Dropdown | `Select.vue` | a drawn list; keeps a stored value that is not among the options |
| Month field | `ui/MonthField.vue` (`.mp.fix`) | ‹ [calendar · month ˅] › ↺ and a 4×3 card, any year; model `YYYY-MM` or '' (`clearable`); `min`/`max` only mark months |
| Date field | `ui/DateField.vue` (`.dpf`) | trigger and a 6×7 card, 오늘; model `YYYY-MM-DD` or '' |
| Underline tabs | `SubTabs.vue` | 42px, outside the cards, a count after the label; overflow arrows |
| Seg, chips, switch | `Seg.vue`, `Pill.vue`, `Switch.vue` | a seg is as wide as its content; chips for picks of a few |
| Big dialog / sheet | `EditSheet.vue`, `ConfirmDialog.vue`, `Sheet.vue` | 600–720px, 44px inputs, 15px text; a bottom sheet on a phone (≤ 90dvh); Escape closes and the focus goes back to the opener; a delete always asks |
| KPI tiles | `ui/KpiTile.vue` in `ui/KpiRow.vue` | round icon in the meaning's pale, the name, the amount (never cut), a second line or `parts` |
| Ratio bar | `ui/RatioBar.vue` | one focusable segment per part with its tooltip, a legend with the share; no text in a segment |
| List row | `ui/ListRow.vue` | icon tile, small grey name, wrapping second line, large amount; the row is a button, actions are their own icon buttons |
| Info box | `ui/InfoBox.vue`, `ui/InfoSection.vue` | the right column; shows only |
| Empty state | `ui/EmptyState.vue` | round icon, one sentence, an optional action |
| 예상 / 확인됨 | `ui/Marker.vue` | a 64px slot: dashed "예상", a check and "확인됨", "취소", "—"; the tooltip says why (storing an actual amount comes in 0.1.10-rc.3) |
| Toast | `Toast.vue` | the dark strip; says what happened, an error stays until closed |
| Shell | `App.vue`, `MoreSheet.vue` | sidebar (folds, its width is saved), header with the path, search and notices; on a phone a top bar, a bottom bar and the 더보기 sheet |

## Screens drawn so far

- **현황** (`src/pages/Dashboard.vue`, `src/components/home/`): the first card holds the title, the month field, the
  phase, CSV and 기록 추가, the basis pill with the month's dates, four KPI tiles — 들어옴 − 보냄 − 빠짐 = 여유, the 여유
  tile with 보내고 남음 and 이 달 지출 — and the ratio bar (생활, 지출, 저축, 투자, 여유). Each tile is a button: the
  info box (a bottom sheet on a phone) then shows what makes the number. Under the card the tabs 이번 달 (the transfer
  lines with their share, the 여유 split, the six-month trend), AI 제안, 예정 (payments in 31 days and after, plan
  changes, what the transfer leaves, the schedule) and 확인할 것. The info box by default: 할 일 (salary to write, AI
  proposals, to-check items, 여유 부족), 곧 나가는 돈 (7 days) and 다가오는 일정.
- **돈의 흐름** (`/flow`): see spec 019 S-11.
- The other screens keep their 0.1.9 layout with the new tokens, font, sidebar and dialogs until their rc.

## Copy rules

- Every visible string exists in Korean and English (`src/i18n/`); screen code holds no Korean text
  (`node scripts/check-i18n.mjs`).
- Buttons name the action ("저장", "삭제"), not the answer. A confirm repeats the object ("이 구독을 삭제할까요?").
- `(선택)` / `(optional)` marks an optional field; the required star is a visual hint only: the server decides what is
  valid.
- Numbers follow the display format of Settings through `src/lib/format.ts`.
- No real names, accounts, products or amounts in samples, docs or tests.

## Changing this file

Token values change in `src/style.css` and, for derived colours, in `src/lib/theme.ts`, together with the unit test and
`tests/contrast.mjs`. Update the tables here in the same commit.
