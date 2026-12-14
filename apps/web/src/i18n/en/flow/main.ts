// English messages: the flow messages, part main.
import type { Messages } from '../../ko'

export const flowMainEn = {
  title: 'Money flow',
  month: 'Pick a month',
  phaseChip: 'Phase {n} {name}',
  phaseMark: 'Phase {n}',
  noPhase: 'No phase',
  addAccount: 'Account',
  addAccountLabel: 'Add account',
  addSend: 'Send',
  addSendLabel: 'Send (add an allocation target or a regular transfer)',
  kpis: "This month's money",
  kIn: 'In · {n}',
  kOut: 'Sent · {n}',
  kRest: 'Left over',
  kLeft: 'Left after sending {amount}',
  kRestSub: 'In − sent − spent',
  kSpend: "This month's spending {amount}",
  bar: 'Split ratio',
  barTip: '{name} {amount}',
  cat: {
    living: 'Living',
    subscriptions: 'Subscriptions',
    saving: 'Savings',
    invest: 'Investing',
    other: 'Other',
    spend: 'Spending',
    rest: 'Left over',
  },
  colIn: 'Money in',
  colAllot: 'Allotted',
  colOut: 'Sent from {name}',
  colNext: 'Where it goes next',
  addTarget: 'Target',
  addTargetLabel: 'Add a split target',
  payName: 'Pay account',
  payNameUnset: 'Pay account · not set',
  restOn: 'Left over {amount}',
  day: 'Day {n}',
  dayNext: 'Next month, day {n}',
  dayPrev: 'Last month, day {n}',
  daysMore: '{days} and {n} more',
  pastWarn: "Changes from a past month — the past months' numbers change",
  subsNode: 'Subscriptions',
  ownBadge: 'from balance',
  ownHint:
    'No target sends this account money this month, so its regular transfers leave its own balance.',
  label: {
    living: 'Living',
    subscriptions: 'Subscriptions',
    saving: 'Savings',
    invest: 'Investment',
    other: 'Other',
  },
  labelLabel: 'Label',
  modeNow: '{hint} This month {amount}.',
  modeNowShort: 'This month {amount}',
  modeTakenShort: '{name} already sends it, so this target gets ₩0',
  targetSteps: { basic: 'Basics', more: 'Months · memo' },
  modeTaken:
    '{name} already sends what leaves this account. So no money is sent twice, this target gets nothing meanwhile.',
  outgoParts: 'As much as goes out, in parts',
  part: {
    round: 'Subscription round-up and currency buffer',
    spendSubs: 'Spendings paid from the subscription account',
    card: 'Card spendings and refills',
    living: 'Living item',
  },
  bill: {
    title: "This month's card bill",
    subs: 'Subscriptions',
    spend: 'Card spendings',
    refill: 'Buffer refills',
    total: 'Total',
    on: 'Paid on {date}',
    by: '{name} sends it',
    apart: 'Comes from {pay} apart · off the left over',
    subsApart: '{name} sends the subscriptions',
    none: 'Nothing leaves with this card this month.',
    accountHint:
      "This month's card spending and buffer refills paid with the cards of {name}, already off the left over above.",
    accountHintBy:
      "This month's card spending and buffer refills paid with the cards of {name}; {target} sends them.",
    who: 'From account',
    charged: 'charged {date}',
  },
  subsBox: { title: 'Subscriptions paid straight from this account', by: '{name} sends it' },
  noAccount: 'No account',
  mapAria: '{amount} comes into {name} and is split {n} ways',
  ribbon: '{from} → {to} {amount}',
  ribbonRest: '{from} → {to} {amount} · all of the left over',
  listLabel: 'Money flow list',
  now: 'Now',
  thisMonth: 'This month',
  monthBox: '{ym}',
  todo: 'To do',
  noTodo: 'Nothing to do.',
  unlinkedTitle: '{name} {amount}',
  unlinkedText: 'No account to receive it',
  pickAccount: 'Pick an account',
  shortTitle: 'Left over is short',
  shortText: "{amount} short · this month's spending is more than what is left after sending",
  // the targets alone are more than what comes in (the wording of the old Pay split, review rc2-r2 F-3)
  shortTargets:
    'Outgoing amounts exceed what comes in by {amount}. Reduce fixed amounts or subscriptions.',
  see: 'View',
  schedule: 'Transfer schedule',
  schedPay: '{from} → {n}',
  schedNone: 'No transfers this month.',
  ongoing: 'ongoing',
  phases: 'Phases',
  addPhase: 'Add phase',
  close: 'Close',
  edit: 'Edit',
  editOf: 'Edit {name}',
  received: 'In',
  fromPay: 'From {from} · day {day} every month',
  outgoing: 'Out',
  none: 'None',
  leftHere: 'Stays',
  leftActualMore:
    'What was really paid is {amount} more than expected, so that much less stays · the transfer stays the same',
  leftActualLess:
    'What was really paid is {amount} less than expected, so that much more stays · the transfer stays the same',
  forecast: 'Balance forecast',
  nextBill: 'Next card bill',
  nextBillNeed: 'Needs',
  nextBillHave: 'Holds',
  nextBillNoRecord: 'Write down a balance to compare what it will hold',
  forecastLast: 'Last record {date} · {amount}',
  forecastNone: 'No balance record, so no forecast. Write a balance in the account view.',
  forecastAt: '{ym} forecast {amount}',
  openAccount: 'Account view',
  sendOn: 'Send on',
  items: 'Split into',
  calc: 'How it is worked out',
  adjust: 'Adjust',
  kind: 'Kind',
  account: 'Account',
  memo: 'Memo',
  transferWhen: 'Day {day} every month · from {from}',
  transferWhenTo: 'Day {day} every month · {from} until before {to}',
  transferOut: 'To {to} · day {day} every month',
  incoming: 'Comes in',
  incomeLink: 'Income',
  salary: 'Salary',
  extra: 'One-off income',
  sending: 'Sent',
  leftAfter: 'Left after sending',
  spendMonth: "This month's spending",
  spendLink: 'Spending',
  spendNone: 'No spending this month.',
  restEq: "Left over = left after sending − this month's spending",
  tryPay: 'Try another take-home',
  split: 'Split the left over',
  splitLead: 'The items the left over is split into. Press one to edit it.',
  phaseFrom: 'Amounts from {ym}',
  phaseRest: '{ym} left over',
  phaseGo: 'See {ym}',
  addedSpend: '+{amount}',
  addedSpendTip: "This month's spending of {amount} paid from the subscription account is added",
  addedSpendLine: "This month's spending +{amount} added",
  receivedTip: 'Received',
  expectedTip: 'Expected',
} satisfies Pick<
  Messages['flow'],
  | 'title'
  | 'month'
  | 'phaseChip'
  | 'phaseMark'
  | 'noPhase'
  | 'addAccount'
  | 'addAccountLabel'
  | 'addSend'
  | 'addSendLabel'
  | 'kpis'
  | 'kIn'
  | 'kOut'
  | 'kRest'
  | 'kLeft'
  | 'kRestSub'
  | 'kSpend'
  | 'bar'
  | 'barTip'
  | 'cat'
  | 'colIn'
  | 'colAllot'
  | 'colOut'
  | 'colNext'
  | 'addTarget'
  | 'addTargetLabel'
  | 'payName'
  | 'payNameUnset'
  | 'restOn'
  | 'day'
  | 'dayNext'
  | 'dayPrev'
  | 'daysMore'
  | 'pastWarn'
  | 'subsNode'
  | 'ownBadge'
  | 'ownHint'
  | 'label'
  | 'labelLabel'
  | 'modeNow'
  | 'modeNowShort'
  | 'modeTakenShort'
  | 'targetSteps'
  | 'modeTaken'
  | 'outgoParts'
  | 'part'
  | 'bill'
  | 'subsBox'
  | 'noAccount'
  | 'mapAria'
  | 'ribbon'
  | 'ribbonRest'
  | 'listLabel'
  | 'now'
  | 'thisMonth'
  | 'monthBox'
  | 'todo'
  | 'noTodo'
  | 'unlinkedTitle'
  | 'unlinkedText'
  | 'pickAccount'
  | 'shortTitle'
  | 'shortText'
  | 'shortTargets'
  | 'see'
  | 'schedule'
  | 'schedPay'
  | 'schedNone'
  | 'ongoing'
  | 'phases'
  | 'addPhase'
  | 'close'
  | 'edit'
  | 'editOf'
  | 'received'
  | 'fromPay'
  | 'outgoing'
  | 'none'
  | 'leftHere'
  | 'leftActualMore'
  | 'leftActualLess'
  | 'forecast'
  | 'nextBill'
  | 'nextBillNeed'
  | 'nextBillHave'
  | 'nextBillNoRecord'
  | 'forecastLast'
  | 'forecastNone'
  | 'forecastAt'
  | 'openAccount'
  | 'sendOn'
  | 'items'
  | 'calc'
  | 'adjust'
  | 'kind'
  | 'account'
  | 'memo'
  | 'transferWhen'
  | 'transferWhenTo'
  | 'transferOut'
  | 'incoming'
  | 'incomeLink'
  | 'salary'
  | 'extra'
  | 'sending'
  | 'leftAfter'
  | 'spendMonth'
  | 'spendLink'
  | 'spendNone'
  | 'restEq'
  | 'tryPay'
  | 'split'
  | 'splitLead'
  | 'phaseFrom'
  | 'phaseRest'
  | 'phaseGo'
  | 'addedSpend'
  | 'addedSpendTip'
  | 'addedSpendLine'
  | 'receivedTip'
  | 'expectedTip'
>
