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
  <div class="pwbox">
    <input
      :id="id"
      v-model="model"
      class="in"
      :type="shown ? 'text' : 'password'"
      :autocomplete="autocomplete"
      :required="required"
    />
    <IconButton
      icon="eye"
      sm
      :label="t('kit.showPassword')"
      :pressed="shown ? 'true' : 'false'"
      @click="shown = !shown"
    />
  </div>
</template>
