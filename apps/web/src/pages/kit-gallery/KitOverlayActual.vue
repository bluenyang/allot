<script setup lang="ts">
import { computed } from 'vue'

import ActualDialog from '../../components/ui/ActualDialog.vue'
import { won } from '../../components/ui/num'
import Toast from '../../components/ui/Toast.vue'
import { TODAY, ROWS } from './data/shared'
import { acts, ad, say, toastNow } from './state'

const adRow = computed(() => ROWS.find((r) => r.key === ad.value) ?? null)
</script>

<template>
  <ActualDialog
    v-if="adRow"
    :name="adRow.name"
    :when="adRow.s1"
    :est="adRow.est"
    :act="acts[adRow.key]"
    :date="adRow.date"
    :today="TODAY"
    receipt-soon="영수증 사진 넣기 · 금액을 읽어 맞춰 봅니다"
    :effect="
      (amt) => ({
        k: '이 달 여유',
        v: won(-278250 - (amt - (acts[adRow!.key]?.amt ?? adRow!.est))),
        fg: 'text-warn-ink',
        sub: '예상 대신 이 금액으로 계산해요',
      })
    "
    @close="ad = null"
    @save="
      (a) => {
        acts[adRow!.key] = a
        say({ text: `${adRow!.name} 실제 금액을 저장했어요` })
        ad = null
      }
    "
    @clear="
      () => {
        delete acts[adRow!.key]
        ad = null
      }
    "
  />
  <Toast
    v-if="toastNow"
    :text="toastNow.text"
    :link="toastNow.link"
    :action="toastNow.action"
    @action="say({ text: '되돌렸어요' })"
    @close="toastNow = null"
  />
</template>
