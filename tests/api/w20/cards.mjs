import { cardsCrudReverts } from './cards-crud-reverts.mjs'
import { cardsRulesDeletes } from './cards-rules-deletes.mjs'

export async function cardsPart() {
  const S = {}
  await cardsCrudReverts(S)
  await cardsRulesDeletes(S)
}
