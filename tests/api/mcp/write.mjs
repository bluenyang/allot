import { writeApplyConfirm } from './write-apply-confirm.mjs'
import { writeLivingAccounts } from './write-living-accounts.mjs'
import { writeScopePropose } from './write-scope-propose.mjs'
import { writeSpendingsRls } from './write-spendings-rls.mjs'

export async function writeMode() {
  const S = {}
  await writeScopePropose(S)
  await writeApplyConfirm(S)
  await writeSpendingsRls(S)
  await writeLivingAccounts(S)
}
