# Allot design system

The rules every screen follows. Values live in `apps/web/src/styles/tokens.css`; Tailwind's names for them in
`apps/web/src/styles/tailwind.css`; the shared parts in `apps/web/src/components/ui/`. The kit gallery at `/_kit`
(`apps/web/src/pages/KitGallery.vue`) shows each part with sample values. Styling is Tailwind classes only: a part's
look is its tokens, never a CSS colour in a screen.

## Rules

1. **Controls never move.** When a state changes (a tab, a chosen card, a month step, a hint that appears), every
   button and switch stays where it was; hints take a fixed slot or wrap below.
2. **One colour per meaning, everywhere**; categories (생활·구독·저축·투자) have no colour of their own. The brand
   colour is for buttons, selection, links and focus only.
3. **One way to draw a chart**: a legend and the drawn tooltip; no text inside some segments only.
4. **Real icons** (`Icon.vue`, Lucide shapes), never first-letter tiles. An icon is decorative: the control around it
   carries the name.
5. **Icon buttons** have an `aria-label`, the drawn tooltip (never the browser `title`) and a round hover ground.
6. **Drawn pickers**: no native `select`, `date` or `month` input (`Dropdown`, `MonthPicker`, `DateField`).
7. **The info box shows, the dialog edits.** The box on the right (`InfoPanel`, a bottom sheet on a phone) holds
   the at-a-glance lists and the details of the chosen row and never a form; every form opens in a big dialog. The
   screen's subject is visible on arrival in a ~1500×800 window.
8. **Short copy.** Card titles are short nouns; an explanation goes in the `?` help bubble next to the title, not in a
   sentence on the card. Lines that state a number or a state stay.
9. **Cut with "…" only when out of room**, and then the whole text in the tooltip (`Ell.vue`); never a break inside a
   word (`word-break: keep-all` on titles).
10. **Number tiles are buttons**: name above, large amount, one line below, a `>` mark. A link to another screen is
    the one `OpenLink` button — "전체보기 ↗", named "○○ 열기" — and a list with such a link shows only a few rows.
11. **No lost inputs**: a redrawn input accepts and stores every value the old one did, and an E2E saves an old value
    and reads it back.
12. **Same role, same shape** on every page: one tab style, one dialog, one list row.

## Tokens

The palette is fixed (no user colours): light is `:root`, dark is the same names under
`@media (prefers-color-scheme: dark)` and `[data-theme="dark"]` — the two dark blocks must stay identical
(`tests/contrast.mjs` reads them). The user chooses only light / dark / system (`ThemeSwitch.vue`,
`apps/web/src/lib/theme.ts` sets `data-theme`).

- **Grounds, lines, ink**: `--page`, `--card`, `--panel`, `--hover`, `--row-hover`, `--tile`, `--soft`, `--sel`,
  `--field`, `--line`, `--line-2`, `--ink`, `--label`, `--ink-2`, `--ink-3`, `--off`; `--tip-bg` / `--tip-ink` for
  tooltip and toast; `--scrim` behind a dialog.
- **Brand**: `--brand`, `--brand-h`, `--brand-bg`, `--on-brand` (and the `--primary-*` aliases).
- **Meanings**, each a mark, an ink and a pale ground (`--x`, `--x-ink`, `--x-bg`): 들어옴 `--in`, 보냄 `--send`, 빠짐
  `--out`, 여유 `--rest`, 저축 `--keep` (teal: what stays in the saving and investing accounts, the user 2026-12-09),
  경고 `--warn`, 잔액 `--bal`. The category tokens `--c-living`, `--c-save`, `--c-invest`,
  `--c-none` are neutrals; `--c-spend` points at `--out`. Spending (빠짐, 지출) is red and 경고 is orange, so spending
  never reads as another meaning (the user, 2026-12-08); a button that deletes (지우기) keeps the red of `--danger`. An
  overflow (여유 below zero) is the warning colour hatched (`--over`).
- **The month's bar** (현황 · 자금 흐름, the same bar): 지출 `--out` · 저축 `--keep` · 여유 `--rest`, each at 70 % so the
  bar is softer than the marks — where the money ends up, by what is left in each account as the flow map's cards show
  it (the user, 2026-12-09): 저축 is what is left in the accounts whose use is saving or invest, 여유 what is left in the
  others, 지출 the rest of 들어옴; so the bar adds up to the cards' 남음. An account left below zero is what the month is
  short by: it is drawn hatched past the 들어옴 line, never netted against what other accounts hold (the user,
  2026-12-09).
- **The flow map's cards** (자금 흐름; the user's mock, 2026-12-10): an account card reads 들어옴 · 이체 · 나감, each with
  its meaning's dot and the amount in ink (grey at ₩0) — 이체 (`--send`) what it sends on to other accounts, 나감
  (`--out`) what it sends to spending cards — then, each under a line and bigger, 남음 and 잔액. 남음 is what is left:
  `--keep` in a saving or investing account, `--rest` in the others, as the month's bar counts it. What a target keeps
  in the pay account is sent nowhere: it is in the pay account's 남음, not its 이체, and on the bar 저축 for a saving or
  investing target, 여유 for another (the user, 2026-12-09). 잔액 is the balance at the month's end (spec 026: from the
  last balance record, from 0 without one), in ink. Two words beside a label, never a line of their own (a 모자람 line
  had pushed the last row out of the card and read as if the balance were short; so there is no 모자람 line, the user
  2026-12-10): 주의 (`--warn-bg` ground, `--warn-ink` text; 남음 in `--warn-ink`) when the account's own 여유 is below
  zero, though the money kept may hold it above zero (the bar draws the shortfall); 경고 (`--danger-bg`, `--danger`; 잔액
  in `--danger`) when the balance is below zero. The card itself keeps its plain border and ground. Red is spending's
  and, for a balance below zero, danger's (the user chose it, 2026-12-10): the dot of 나감 is the spending mark, the 경고
  amount the deeper `--danger`;
  **tag colours** (spec 027, the user 2026-12-11: "전용 색 8개, 카드만"): an account or a user's outgo card may take one
  of eight tag colours (rose, plum, sky, lime, yellow, olive, brown, slate; `--tag-*` and its pale `--tag-*-bg`). They
  are not meaning colours: only that card's icon tile and a 3px top edge take one; its rows, its ribbons and the
  warning looks keep the meaning colours. Each mark is 3:1 or more on the card and on its pale ground. Without an
  account set for the salary, its card reads 급여 통장 · 미지정 in the dashed look (it needs 통장 연결);
  a **buffer use** (spec 027) reads as one card payment and refills, never as an installment: 카드 결제 {date} {amount}
  beside its rounds, each round 채우기 k/n, the rounds table's date column 채우는 날; in the calendar and 현황 결제 예정 the
  card payment is a line of its own (it takes no actual amount; its refills do) and in the flow's bill box a refill is
  버퍼 채우기. An account that pays a card shows 다음 카드 결제 (date, 필요, 있음) in its box; 있음 below 필요 is in the
  warning ink and sends a notice;
  a spending card reads 빠짐 (`--out`): the money leaves the assets there. 나감 and 빠짐 are two words on purpose (the
  user, 2026-12-08): an account sends money out to be spent, a spending card is where it is spent.
- **Shape**: `--r-card` 14, `--r-ctl` 9, `--r-dlg` 18, `--r-sm` 7; chips are round. Shadows `--sh-05` … `--sh-25`.
- **Type**: `--f-ui` Pretendard Variable (served by the app, `fonts.css`; no font CDN), `--f-mono` IBM Plex Mono for
  codes and dates. Body 14px / 1.5 / −0.005em. Page title 26 · 700 (`PageHead`), card title 15 · 600, amounts large and
  dark, names small and faint. Amounts and dates use tabular figures; negatives use U+2212 (`−₩278,250`).

Tailwind reads the tokens through `@theme inline` in `tailwind.css`: one class per meaning (`bg-income`,
`text-income-ink`, `bg-income-soft`; `send`, `spend`, `rest`, `warn`, `bal`, `living`, `saving`, `invest`,
`neutral`), the grounds and inks by their token names (`bg-card`, `text-ink-3`, `border-line`), sizes in px
(`text-13`, 1 spacing unit = 4px). `tone.ts` maps a `Tone` to these classes; a part receives a tone, never a colour.

## Parts

Interactive parts are built on Reka UI (headless; keyboard and ARIA come from it) and look only like the tokens. Keep a
part's props and events when its inside changes; a new shape goes into the kit first, then into a screen.

| part | file | what |
|---|---|---|
| Tooltip | `Tooltip.vue`, `v-tip` (`lib/tooltip.ts`) | one drawn bubble: hover and keyboard focus; Escape, blur and press hide it |
| Icon button | `IconButton.vue` | icon only; `aria-label` = tooltip |
| Buttons | `Button.vue`, `TextButton.vue` | 36px, 32 small, 40 in a dialog; one primary per view |
| Help | `HelpButton.vue` | the small `?` after a label; its explanation is the tooltip |
| Pickers | `Dropdown.vue`, `Combobox.vue`, `MonthPicker.vue`, `DateField.vue`, `MoneyInput.vue` | drawn; a stored value the options lack is kept |
| Tabs, seg, chips, switch | `Tabs.vue`, `Seg.vue`, `Chips.vue`, `Pill.vue`, `Switch.vue` | underline tabs 44px, outside the cards; a seg is as wide as its content |
| Dialog | `Dialog.vue` + `lib/useEditor.ts` | every form: 600–720px, 44px inputs, inner scroll, a bottom sheet on a phone; Escape closes and focus returns; a delete always asks |
| Page head | `PageHead.vue` | the screen name and one line, the month and the main actions on the right |
| Cards and tiles | `Card.vue`, `HeroCard.vue`, `Kpi.vue`, `KpiRow.vue`, `StatTile.vue`, `KvTiles.vue` | a number tile is a button (rule 10) |
| Lists | `ListRow.vue`, `LedgerRow.vue`, `DataTable.vue`, `RowActions.vue`, `Ell.vue` | icon tile, faint name, large amount; actions are their own icon buttons |
| Charts | `RatioBar.vue`, `OverBar.vue`, `MiniBars.vue`, `SparkArea.vue`, `DiffBars.vue`, `FlowRibbons.vue`, `FlowTree.vue` | one legend and tooltip style (rule 3) |
| States | `Mark.vue`, `EmptyState.vue`, `Toast.vue`, `Note.vue`, `DangerBox.vue` | `Mark` is a 64px slot (예상 / 확인됨 / 취소) so it never moves its neighbours |
| Shell | `components/shell/`, `ThemeSwitch.vue` | sidebar (folds, width saved), phone top bar, bottom bar and the 더보기 sheet |

## Copy

- Every visible string exists in Korean and English (`apps/web/src/i18n/`); screen code holds no Korean text
  (`node scripts/check-i18n.mjs`).
- Buttons name the action ("저장", "삭제"), not the answer. A confirmation repeats the object ("이 구독을 삭제할까요?").
- `(선택)` / `(optional)` marks an optional field; the server decides what is valid.
- Numbers follow the display format of Settings through `apps/web/src/lib/format.ts`.
- No real names, accounts, products or amounts in samples, docs or tests.

## Changing this file

Token values change in `tokens.css` (both dark blocks) with `tests/contrast.mjs`; names change in `tailwind.css` and
`tone.ts` too. Update this file in the same commit.
