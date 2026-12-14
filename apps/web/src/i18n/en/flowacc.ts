// English messages of flowacc.ko.ts, typed against the Korean list.
import type { FlowaccMessages } from '../ko/flowacc'

export const flowaccEn: FlowaccMessages = {
  fa: {
    title: 'fa',
    keep: 'Keep',
    view: 'View',
    edit: 'Edit',
    viewOf: 'View {name}',
    editOf: 'Edit {name}',
    acc: {
      iconNote:
        "Lists and the flow map show this icon. The default is the icon of the account's kind.",
      deleteHead: 'Delete account',
      deleteText: 'Deletes this account. It cannot be deleted while a buffer-use spending uses it.',
    },
    bal: {
      editOf: 'Edit the balance of {date}',
      none: 'No balance written down yet.',
      deleteHead: 'Delete balance',
      deleteText: 'Deletes the balance written down for this day.',
    },
    card: {
      deleteHead: 'Delete card',
      deleteText:
        'Deletes this card. Spendings made with it stay without a card and keep their rounds. It cannot be deleted while a buffer use goes through it.',
    },
    xfer: {
      iconNote:
        "Lists and the flow map show this icon. The default is the receiving account's icon.",
      noStop: 'No stop month',
      deleteHead: 'Delete regular transfer',
      deleteText: 'Deletes this regular transfer. It leaves the balance forecast too.',
    },
    oc: {
      iconNote: "The flow map shows this icon. The default is the icon of the outgo card's kind.",
      deleteHead: 'Delete outgo card',
      deleteText: 'Deletes this outgo card. The items in it are not deleted.',
    },
    setup: {
      addAccount: 'Account',
      addCard: 'Card',
      livingManage: 'Manage in Living costs',
    },
  },
}
