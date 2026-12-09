<script setup lang="ts">
import { ref } from 'vue'

import Button from '../../components/ui/Button.vue'
import Card from '../../components/ui/Card.vue'
import Icon from '../../components/ui/Icon.vue'
import LoginCard from '../../components/ui/LoginCard.vue'
import PasswordInput from '../../components/ui/PasswordInput.vue'

const email = ref('demo@example.com')
const pw = ref('password')
</script>

<template>
  <Card
    title="로그인 카드"
    desc="사이드바 없는 가운데 카드 (로그인 · 앱 연결). 폭 420 (앱 연결 480), 입력·버튼 44px."
  >
    <div class="flex min-w-0 flex-col gap-3.5 px-4.5 py-4">
      <div
        class="relative flex justify-center overflow-hidden rounded-[10px] border border-line-2 bg-page px-4 py-7"
      >
        <LoginCard
          title="로그인"
          tagline="개인 재무 원장"
          title-id="lg-t"
        >
          <p
            class="m-0 flex items-center gap-2 rounded-[8px] bg-tile px-3 py-2.5 text-13 text-label"
          >
            <Icon name="phone" />로그인하면 앱으로 돌아가요.
          </p>
          <div
            data-testid="field"
            data-fld
            class="group/fld flex min-w-0 flex-col gap-1.5"
          >
            <label
              data-testid="field-label"
              class="m-0 block text-13 font-semibold text-label"
              for="lg-email"
              >이메일</label
            ><input
              id="lg-email"
              v-model="email"
              class="block h-11 w-full rounded-[10px] border border-line bg-field px-3 py-0 text-15 text-ink"
              type="email"
              autocomplete="off"
            />
          </div>
          <div
            data-testid="field"
            data-fld
            class="group/fld flex min-w-0 flex-col gap-1.5"
          >
            <label
              data-testid="field-label"
              class="m-0 block text-13 font-semibold text-label"
              for="lg-pw"
              >비밀번호</label
            ><PasswordInput
              id="lg-pw"
              v-model="pw"
              autocomplete="off"
            />
          </div>
          <Button
            kind="pri"
            icon="login"
            >로그인</Button
          >
          <p
            class="m-0 flex items-center gap-2.5 text-12 text-ink-3 before:h-0.25 before:flex-1 before:bg-line after:h-0.25 after:flex-1 after:bg-line"
            aria-hidden="true"
          >
            또는
          </p>
          <div class="flex flex-col gap-2.5">
            <Button icon="key">패스키로 로그인</Button>
          </div>
          <p
            class="m-0 flex items-start gap-2 rounded-[8px] border border-warn-line bg-warn-box px-3 py-2.5 text-13 text-warn-ink"
            role="note"
          >
            <Icon name="alert" /><span>이메일이나 비밀번호가 맞지 않아요.</span>
          </p>
        </LoginCard>
      </div>
    </div>
  </Card>
</template>
