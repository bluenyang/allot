<script setup lang="ts">
import { computed } from 'vue'

import Ell from '../../../components/ui/Ell.vue'
import Pill from '../../../components/ui/Pill.vue'
import RowActions from '../../../components/ui/RowActions.vue'
import { t } from '../../../i18n'
import { vEll } from '../../../lib/ell'
import { ADMISSION, type User } from '../admin'
import { fmtDate, STATUS, statusTone, usersSummary } from '../userView'

const props = defineProps<{ users: readonly User[]; meId: string }>()
const emit = defineEmits<{ manage: [user: User] }>()
const summary = computed(() => usersSummary(props.users))
</script>

<template>
  <section
    data-scard
    class="scard group/scard flex min-w-0 flex-col gap-0 overflow-visible rounded-card border border-line bg-card p-0"
    data-testid="admin-users"
  >
    <div
      data-testid="sch"
      data-sch
      class="sch group/sch flex flex-wrap items-baseline justify-between gap-2 px-5 py-4 max-[760px]:px-4 max-[760px]:py-3.5"
    >
      <h2 class="m-0 text-15 font-bold">{{ t('admin.accounts') }}</h2>
      <span class="text-12 text-ink-3">{{ summary }}</span>
    </div>
    <div class="overflow-x-auto">
      <table class="tbl phc w-full border-collapse text-14 max-[760px]:block">
        <thead class="max-[760px]:hidden">
          <tr
            class="max-[760px]:flex max-[760px]:flex-wrap max-[760px]:items-center max-[760px]:gap-x-3.5 max-[760px]:gap-y-1 max-[760px]:border-b max-[760px]:border-b-pale max-[760px]:px-3.5 max-[760px]:py-3 max-[760px]:after:order-1 max-[760px]:after:h-0 max-[760px]:after:[flex-basis:100%] max-[760px]:last:[border-bottom:0]"
          >
            <th
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
              scope="col"
            >
              {{ t('login.email') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('admin.name') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('admin.role') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('admin.status') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('admin.admissionCol') }}
            </th>
            <th
              scope="col"
              class="border-b border-b-line px-4 py-2.5 text-left text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ t('admin.createdCol') }}
            </th>
            <th
              scope="col"
              class="r border-b border-b-line px-4 py-2.5 text-right text-12 font-semibold whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <span class="sr-only">{{ t('admin.manage') }}</span>
            </th>
          </tr>
        </thead>
        <tbody class="max-[760px]:block">
          <tr
            class="max-[760px]:flex max-[760px]:flex-wrap max-[760px]:items-center max-[760px]:gap-x-3.5 max-[760px]:gap-y-1 max-[760px]:border-b max-[760px]:border-b-pale max-[760px]:px-3.5 max-[760px]:py-3 max-[760px]:after:order-1 max-[760px]:after:h-0 max-[760px]:after:[flex-basis:100%] max-[760px]:last:[border-bottom:0]"
            v-for="u in users"
            :key="u.id"
            :data-user="u.email"
          >
            <td
              class="nmc w-full max-w-0 border-b border-b-pale px-4 py-3 align-middle first:pl-5 last:pr-5 max-[760px]:block max-[760px]:w-auto max-[760px]:max-w-none max-[760px]:min-w-0 max-[760px]:[flex:1_1_0] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <span class="flex flex-nowrap! flex-wrap items-center gap-1.5! gap-2.5"
                ><b
                  data-testid="nm"
                  v-ell
                  data-nm
                  class="group/nm block max-w-full min-w-0 overflow-hidden font-semibold wrap-anywhere break-keep text-ellipsis whitespace-nowrap"
                  >{{ u.email }}</b
                ><small
                  v-if="u.id === meId"
                  class="flex-none text-12 text-ink-3"
                  >{{ t('admin.me') }}</small
                ></span
              >
            </td>
            <td
              class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5 max-[760px]:data-[l]:flex max-[760px]:data-[l]:min-w-0 max-[760px]:data-[l]:items-baseline max-[760px]:[&:not(:empty)]:data-[l]:before:mr-1.5 max-[760px]:[&:not(:empty)]:data-[l]:before:text-12 max-[760px]:[&:not(:empty)]:data-[l]:before:font-semibold max-[760px]:[&:not(:empty)]:data-[l]:before:text-ink-3 max-[760px]:[&:not(:empty)]:data-[l]:before:content-[attr(data-l)]"
              :data-l="t('admin.name')"
            >
              <Ell
                :text="u.name"
                class="max-w-40!"
              />
            </td>
            <td
              class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <Pill :tone="u.role === 'admin' ? 'brand' : 'none'">{{
                u.role === 'admin' ? t('shell.roleAdmin') : t('shell.roleUser')
              }}</Pill>
            </td>
            <td
              class="border-b border-b-pale px-4 py-3 align-middle whitespace-nowrap first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <Pill :tone="statusTone(u)">{{ STATUS(u) }}</Pill>
            </td>
            <td
              class="border-b border-b-pale px-4 py-3 align-middle text-12 whitespace-nowrap text-ink-3 first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ ADMISSION(u.admission) }}
            </td>
            <td
              class="border-b border-b-pale px-4 py-3 align-middle text-12 whitespace-nowrap text-ink-3 tabular-nums first:pl-5 last:pr-5 max-[760px]:order-2 max-[760px]:block max-[760px]:[flex:0_1_auto] max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:text-13 max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              {{ fmtDate(u.createdAt) }}
            </td>
            <td
              class="r act border-b border-b-pale px-4 py-3 text-right align-middle first:pl-5 last:pr-5 max-[760px]:ml-auto max-[760px]:block max-[760px]:flex-none max-[760px]:border-0 max-[760px]:p-0! max-[760px]:text-left max-[760px]:first:pl-3.5 max-[760px]:last:pr-3.5"
            >
              <RowActions
                :items="[
                  {
                    icon: 'sliders',
                    label: t('admin.manageLabel', { email: u.email }),
                    tip: t('admin.manage'),
                    onClick: () => emit('manage', u),
                  },
                ]"
              />
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  </section>
</template>
