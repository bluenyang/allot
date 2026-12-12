// English messages: the flow messages, part more.
import type { Messages } from '../../ko'

export const flowMoreEn = {
  send: {
    title: 'Send',
    desc: 'From the pay account it is an allocation target; from another account, a regular transfer.',
    from: 'From account',
    to: 'To account',
    pick: 'Choose an account',
    name: 'Name',
    namePh: 'e.g. Housing savings',
    how: 'Amount',
    fixedHint:
      'The amount of phase {phase}. It is sent from the month looked at; the months before stay as they are. Set other phases in the phase editor.',
    noPhaseHint: 'This month has no phase. Add a phase, then put the amount in it.',
    outgoHint:
      'Sends what leaves the receiving account that month as regular transfers (and the subscriptions paid from it unless the subscription transfer comes there). Money the card bills and the subscription transfer already bring there is not counted twice.',
    payDay: 'Every month on day {n} · the transfer day',
    needTo: 'Choose the account it goes to.',
    add: 'Add',
  },
  change: {
    btn: 'Change the sending account',
    title: '{name} · change the sending account',
    newFrom: 'New sending account',
    fromMonth: 'It changes from {ym}. The months before stay as they are.',
    toTransfer: 'Makes {n} regular transfer(s) from {from} to {to} (day {day} of every month):',
    run: '{from} ~ {to} · {amount}',
    runOpen: 'from {from} · {amount}',
    targetStops: "The allocation target '{name}' is kept and sends until the month before {ym}.",
    targetGoes: "The allocation target '{name}' starts in {ym} or later, so it is deleted.",
    restUp: 'This money now leaves {from}; the left over of those months grows by it.',
    toTarget:
      "The pay account {pay} sends {amount} a month to a fixed allocation target '{name}' (on the transfer day {day}, in phase {phases}){until}.",
    until: ', until the month before {ym}',
    transferStops: 'The regular transfer stays until the month before {ym}.',
    transferGoes: 'The regular transfer starts in {ym} or later, so it is deleted.',
    restDown:
      'This money now comes from the pay; the left over of those months goes down by {amount} a month.',
    moveTransfer: "The regular transfer '{name}' leaves {from}. Its amount and day stay.",
    undoNote: 'It changes at once, and one revert in the history takes it back.',
    noAmount: 'From {ym} this target gets nothing, so there is nothing to move.',
    noPhase:
      "No phase covers this transfer's months, so a fixed target has nowhere to keep its amount. Add a phase first.",
    nothingLeft: 'This transfer stops before {ym}, so there is nothing to move.',
    outgo:
      'A target set to "as much as goes out" changes every month, so it cannot become a transfer. Set it to a fixed amount first.',
    notFixed: '{kind} is worked out, so its sending account cannot change.',
    same: 'That is the account it leaves now.',
    save: 'Change',
  },
  range: {
    from: 'Sends from',
    stop: 'Stops in',
    hint: 'Empty: from the start, with no end. Nothing is sent from the stop month on.',
    since: 'Sends from {ym}',
    until: 'Sends until the month before {ym}',
    between: 'Sends from {from} until the month before {to}',
  },
  // spec 019 S-32…S-36: the map's income, allotment and outgo cards
  inc: {
    title: 'Income',
    expected: 'Expected',
    received: 'Received',
    used: 'In this month',
    account: 'Account it comes into',
    pooled: 'Split together in {pay}',
    noAccount: 'No account set',
    edit: 'Edit in Income',
    extra: 'Came in once',
  },
  acc: {
    targets: 'Money in, by purpose',
    transfersIn: 'From other accounts',
    outs: 'Money out',
    addOutgo: 'Outgo',
    addOutgoLabel: 'Add an outgo card to {name}',
    addTarget: 'Allot',
    addTargetLabel: 'Add an allotment to {name}',
    own: 'No money comes into this account this month: what goes out leaves its own balance.',
    total: 'Money in',
  },
  oc: {
    kind: { regular: 'Regular', general: 'General', deposit: 'Savings deposit' },
    items: 'Going out this month',
    depositIn: 'Going in this month',
    on: 'Attached to {name}',
    none: 'Nothing goes out this month.',
    part: {
      subscription: 'Subscription',
      living: 'Living item',
      spending: 'Spending',
      card: 'Card bill',
      refill: 'Buffer refill',
      transfer: 'Regular transfer',
      target: 'Allotment',
    },
    edit: 'Edit {name}',
    leavesPay: 'Straight from {pay} · off the left over',
  },
  ocEd: {
    add: 'Add an outgo card',
    edit: 'Edit the outgo card',
    desc: 'Bundle what goes out on a card. An item can be in one outgo card only.',
    kind: 'Kind',
    name: 'Name',
    source: 'Attached to',
    items: 'Items',
    itemsHint:
      'The items you tick go out from this card. An item paid from an account can only be ticked on a card of that account.',
    group: {
      subscription: 'Subscriptions',
      living: 'Living items',
      spending: 'Spendings',
      card: 'Credit cards',
    },
    taken: "In '{card}'",
    account: 'Paid from {account}',
    deposit: 'Deposit account',
    depositHint: 'Shows what goes into this account this month (regular transfers, allotments).',
    needName: 'Enter a name.',
    needAccount: 'Choose the deposit account.',
    noItems: 'Nothing to choose.',
    pick: 'Choose an account',
  },
  absent: {
    title: 'Not this month {n}',
    hint: 'Targets with no amount in this phase, or whose account has stopped.',
    edit: 'Edit {name}',
  },
  phaseAdd: 'Add to this phase',
  phaseAddLabel: 'Targets to add to this phase',
  modeLabel: 'Amount mode',
  modeHint: {
    amount: 'Set the amount in each phase.',
    outgo:
      'Sends everything that leaves the receiving account that month: the subscriptions paid from it (rounded up, with the currency buffer), the bills and refills of the cards it pays, its regular transfers, and the living items when labelled Living.',
    remainder:
      'Gets what is left after everything else. All the left over is saved with the label Other.',
  },
  cardPay: {
    section: 'Cards',
    line: 'Paid from: {name}',
    none: 'No paying account',
    change: 'Change paying account',
    changeOf: 'Change the paying account of {name}',
    title: '{name} · paying account',
    desc: "Choose the account this card's bills are paid from. Nothing else of the card changes.",
    label: 'Paying account',
  },
  along: { yes: 'Sent with it', no: 'Not sent' },
  mode: { amount: 'Fixed', outgo: 'As much as goes out', remainder: 'All the left over' },
  tabs: {
    label: 'Accounts and settings',
    accounts: 'Accounts · cards',
    living: 'Living costs',
    settings: 'Split settings',
  },
  link: {
    title: '{name} · pick an account',
    desc: 'Pick the account that receives {amount}.',
    none: 'Not linked',
    noneOff: 'A target must be linked to an account',
    newAccount: '+ New account',
    newHint: 'Only a name and a bank',
    save: 'Link',
    isPay: 'The salary comes in here, so it cannot be chosen',
    payAction: 'Link an account',
    payTitle: 'Choose the pay account',
    payDesc: 'Choose the account the salary comes into. The split is sent from it.',
    cardAction: 'Set the paying account',
    pickCard: 'Choose a card',
  },
} satisfies Pick<
  Messages['flow'],
  | 'send'
  | 'change'
  | 'range'
  | 'inc'
  | 'acc'
  | 'oc'
  | 'ocEd'
  | 'absent'
  | 'phaseAdd'
  | 'phaseAddLabel'
  | 'modeLabel'
  | 'modeHint'
  | 'cardPay'
  | 'along'
  | 'mode'
  | 'tabs'
  | 'link'
>
