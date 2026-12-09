<script setup lang="ts">
// 비밀번호 칸 (board 로그인 카드 > .pwbox): the password input with an eye button that shows or hides it (aria-pressed).
import { ref } from 'vue'

import { t } from '../../i18n'
import IconButton from './IconButton.vue'

defineProps<{ id?: string; autocomplete?: string; required?: boolean }>()
const model = defineModel<string>({ required: true })
const shown = ref(false)
</script>

<template>
  <div class="relative [[data-setline]>&]:min-w-0 [[data-setline]>&]:flex-1">
    <input
      :id="id"
      v-model="model"
      class="block h-11 w-full rounded-[10px] border border-line bg-field py-0 pr-12 pl-3.5 text-ink group-data-dlg/dlg:pl-3 group-data-dlg/dlg:text-15 group-data-lbody/lbody:pl-3 group-data-lbody/lbody:text-15"
      :type="shown ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :required="required"
    />
    <IconButton
      class="absolute top-1 right-1"
      icon="eye"
      sm
      :label="t('kit.showPassword')"
      :pressed="shown ? 'true' : 'false'"
      @click="shown = !shown"
    />
  </div>
</template>
