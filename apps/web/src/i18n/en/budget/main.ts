// English messages: the budget messages, part main.
import type { BudgetMessages } from '../../ko/budget'

export const budgetMainEn = {
  title: 'Budget',
  linkPay: 'View pay split',
  srcAria: 'Money coming in',
  fromPay: 'Pay split · {name}',
  account: 'Receiving account',
  notLinked: 'Not linked',
  linkHint: 'Link an account to the target in the pay split',
  bufferOf: 'Buffer {amount}',
  itemAccounts: 'Sent to {n} item accounts',
  day: 'Transfer day',
  dayValue: 'Day {day} of each month',
  nextTransfer: 'Next transfer {date}',
  split: 'How it is split',
  splitAmount: 'By amount',
  splitRatio: 'By ratio',
  splitSaved: 'Split saved',
  itemsTotal: 'Amount per item',
  editTotal: 'Edit total',
  editTotalOf: 'Edit the {cat} total',
  kpiAria: 'Sent every month',
  kpiLaterAria: 'Saved, totals and projections',
  kpiMore: '{n} more',
  sum: 'Total',
  sumItems: '{n} items · {amount}',
  sumRatio: 'Ratio {pct}% · {sum} / {total}',
  colAmount: 'Monthly',
  colRatioAmount: 'Ratio · monthly',
  monthly: 'Every month',
  phaseAmount: 'Phase {n} amount',
  perMonth: '= {amount} / month',
  fromMonth: 'From {ym}',
  stopped: 'Stopped from {ym}',
  editItem: 'Edit {name}',
  empty: 'No items yet. Use ‘{add}’ to make the first one.',
  createTarget: 'Create the {cat} allotment',
  createTargetFirst: "Add an item first: the allotment is linked to an item's account.",
  perItemNote:
    "{n} {cat} items get their money per account from Other-labelled allotments on Money flow. To follow this menu's amounts, give those allotments the {cat} label.",
  noTargetNote:
    'Money flow has no {cat} allotment. Once you create it, each item’s month amount goes to its account.',
  targetCreated: 'Target ‘{name}’ created',
  adjustedSub: 'Adjusted for this month only · was {amount}',
  tabHistory: 'By month',
  tabMaturity: 'Maturities',
  status: {
    adjusted: 'Adjusted to {amount} for this month only · split over the items by their amounts',
    adjustedNoItem:
      'Adjusted to {amount} for this month only · no item sends this month, so only the pay split amount changes',
    living: 'This total becomes the living cost amount of the pay split',
    livingBy: '{amount} is sent by {name}',
    livingCard: '{amount} leaves from {card}',
    livingNoTarget: 'The pay split has no living cost target, so this is not in the pay split yet',
    noTarget: 'Money flow has no {cat} allotment, so these items are not allotted yet',
    noPhase: 'No phase this month, so the total is 0 · create a phase in the pay split first',
    same: 'Matches the {cat} amount of the pay split',
    sameRatio: 'Ratio total 100% · matches the {cat} amount of the pay split',
    under: '{amount} not split · it stays left over',
    over: '{amount} over · raise the {cat} total in the pay split or lower the items',
    ratioUnder: 'Ratio total {pct}% · {rest}% stays left over',
    ratioOver: 'Ratio total {pct}% · {over}% over',
  },
  living: {
    title: 'Living costs',
    desc: 'Set the money you spend every month, such as food, transport and allowance, item by item. The items add up to the living cost of the pay split.',
    addLabel: 'Add item',
    listTitle: 'Living cost items',
    tabList: 'Items',
    colName: 'Item',
    colMeta: 'Note',
    colProg: 'Share',
    cat: 'living cost',
    srcSub: 'Items added up · sent on day {day}',
    splitHint: 'The items add up to the living cost of the pay split',
    share: '{pct}% of living costs',
    note: 'Deleting an item or changing its amount changes the living cost amount of the pay split too.',
    kpiSum: 'Living costs this month',
    kpiSumSub: 'Next month {amount}',
    kpiCount: 'Items',
    kpiCountValue: '{n}',
    kpiCountSub: '{n} with phase amounts',
    kpiBuffer: 'Living account buffer',
    kpiBufferSub: 'In use {used} · left {left}',
    kpiBufferNone: 'Link an account to the living target to see it',
  },
  saving: {
    title: 'Savings',
    desc: 'Keep the money you save, such as installment savings or an emergency fund, product by product. Set an amount per product, or split the savings total by ratio.',
    addLabel: 'Add product',
    listTitle: 'Savings products',
    tabList: 'Products',
    colName: 'Product',
    colMeta: 'Rate · term',
    colProg: 'Progress',
    cat: 'savings',
    targetName: 'Savings',
    amountHint: 'Set an amount per product',
    ratioHint: 'When the savings total changes, it is split again by ratio',
    noteAmount:
      'The product amounts add up to the savings amount of the pay split. Changing an amount changes the pay split too.',
    noteRatio:
      'Split by ratio, the product amounts are worked out again when the savings total changes in the pay split, rounded to the nearest 1,000.',
    kpiMonth: 'Savings this month',
    kpiMonthSub: 'Sent to {n} products',
    kpiNext: 'Next transfer',
    kpiNextSub: '{amount} · {n} products',
    kpiSaved: 'Saved so far',
    kpiSavedSub: 'Expected at month end · no interest · {n} accounts',
    kpiNoRecord: 'Write down a balance once to see it',
    kpiYear: 'In a year',
    kpiYearSub: 'End of {ym} · monthly transfers only',
    kpiGoal: 'To the goals',
    kpiGoalSub: '{n} products with a goal',
    kpiGoalNone: 'No goals',
    kpiGoalNoneSub: 'Set a goal amount on a product to see it',
    progGoal: '{cur} / goal {goal} · {pct}%',
    progSaved: 'Saved {cur}',
    progNoRecord: 'Write down a balance once to see the progress',
    metaGoal: 'Goal {amount}',
  },
  invest: {
    title: 'Investing',
    desc: 'Set how much goes into each account, such as a CMA, ISA or pension savings, every month. Set an amount, or split the investment total by ratio.',
    addLabel: 'Add account',
    listTitle: 'Investment accounts',
    tabList: 'Accounts',
    colName: 'Account',
    colMeta: 'Limit · note',
    colProg: 'Paid this year',
    cat: 'investment',
    targetName: 'Investing',
    amountHint: 'Set an amount per account',
    ratioHint: 'When the investment total changes, it is split again by ratio',
    noteAmount:
      'Set by amount, the account amounts stay when the investment total changes. They add up to the investment amount of the pay split.',
    noteRatio:
      'Split by ratio, the account amounts are worked out again when the investment total changes in the pay split, rounded to the nearest 1,000.',
    kpiMonth: 'Investment this month',
    kpiMonthSub: 'Sent to {n} accounts',
    kpiYear: 'Sent this year',
    kpiYearSub: 'Jan–month {m} · as planned',
    kpiLimit: 'Limit use',
    limitOk: 'Room left',
    limitNear: 'Close',
    limitOver: 'Over',
    kpiLimitSub: '{n} accounts with an annual limit · planned and recorded this year',
    kpiLimitNone: 'No limits',
    kpiNoRecord: 'Write down a balance once to see it',
    kpiLimitNoneSub: 'No account has an annual limit',
    kpiNext: 'Next transfer',
    kpiNextSub: '{amount} · {n} accounts',
    progLimit: '{paid} / {limit} · {pct}%',
    progYear: 'This year {paid}',
    metaLimit: 'Annual limit {amount}',
    metaNoLimit: 'No limit',
  },
  kinds: {
    living: {
      food: 'Food',
      transit: 'Transport',
      allowance: 'Allowance',
      goods: 'Household goods',
      other: 'Other',
    },
    saving: {
      fixed: 'Fixed savings',
      free: 'Flexible savings',
      parking: 'Parking account',
      deposit: 'Deposit',
      other: 'Other',
    },
    invest: {
      isa: 'ISA',
      pension: 'Pension savings',
      irp: 'IRP',
      cma: 'CMA',
      stock: 'Brokerage account',
      other: 'Other',
    },
  },
  methods: {
    debit: 'Debit card',
    credit: 'Credit card',
    cash: 'Cash',
    transfer: 'Bank transfer',
  },
  terms: {
    m6: '6 months',
    m12: '12 months',
    m24: '24 months',
    none: 'No maturity',
    other: 'Type it',
  },
} satisfies Pick<
  BudgetMessages['budget'],
  | 'title'
  | 'linkPay'
  | 'srcAria'
  | 'fromPay'
  | 'account'
  | 'notLinked'
  | 'linkHint'
  | 'bufferOf'
  | 'itemAccounts'
  | 'day'
  | 'dayValue'
  | 'nextTransfer'
  | 'split'
  | 'splitAmount'
  | 'splitRatio'
  | 'splitSaved'
  | 'itemsTotal'
  | 'editTotal'
  | 'editTotalOf'
  | 'kpiAria'
  | 'kpiLaterAria'
  | 'kpiMore'
  | 'sum'
  | 'sumItems'
  | 'sumRatio'
  | 'colAmount'
  | 'colRatioAmount'
  | 'monthly'
  | 'phaseAmount'
  | 'perMonth'
  | 'fromMonth'
  | 'stopped'
  | 'editItem'
  | 'empty'
  | 'createTarget'
  | 'createTargetFirst'
  | 'perItemNote'
  | 'noTargetNote'
  | 'targetCreated'
  | 'adjustedSub'
  | 'tabHistory'
  | 'tabMaturity'
  | 'status'
  | 'living'
  | 'saving'
  | 'invest'
  | 'kinds'
  | 'methods'
  | 'terms'
>
