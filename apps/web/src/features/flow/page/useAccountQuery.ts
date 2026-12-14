import { onActivated, watch, type Ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { status, store } from '../../../lib/store'

/**
 * "/flow?account=<id>" (spec 029 D-1, the balance-record notices): that account's sheet with its balance editor open (a
 * new record dated today). Only `account` is taken out of the address; an id that is not one of the user's accounts
 * opens nothing. It waits for the store: an address opened before the state is read is handled once it is.
 */
export function useAccountQuery(accView: Ref<string | null>, accBalance: Ref<string | null>) {
  const route = useRoute()
  const router = useRouter()
  function check() {
    if (route.meta.page !== 'flow') return // kept alive: other pages' addresses are not ours
    const id = route.query.account
    if (typeof id !== 'string' || !status.loaded) return
    const { account: _account, ...rest } = route.query
    void router.replace({ path: route.path, query: rest })
    if (!store.accounts.some((a) => a.id === id)) return
    accView.value = id
    accBalance.value = id
  }
  onActivated(check)
  watch(() => [route.query, status.loaded], check, { immediate: true })
}
