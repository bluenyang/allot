import { ref, computed } from 'vue'

import { type IconName } from '../../components/ui/icons'
import { type Actual } from '../../components/ui/mark'
import { NOW, LINKS } from './data/shared'

// ── the board's section list (snav), kept in the address (?sec=) so a screenshot can open one
export const gTheme = ref<'light' | 'dark' | 'system'>('system')

export const tab = ref<'gen' | 'inst' | 'subs'>('gen')

export const segF = ref<'all' | 'est' | 'ok' | 'off'>('all')

export const segU = ref<'won' | 'man' | 'auto'>('won')

export const cho = ref<'split' | 'buffer' | 'once'>('split')

export const sw1 = ref(true)

export const money = ref<number | null>(890000)

export const memo = ref('')

export const memoDlg = ref('')

// pickers
export const ddPay = ref<'all' | 'card' | 'salary' | 'hub'>('all')

export const ddAcct = ref<'living' | 'hub' | 'save' | 'none'>('living')

export const ym = ref(NOW)

export const ym3 = ref('')

export const dt = ref('2026-11-25')

export const ico = ref<IconName>('utensils')

// 흐름 띠 with picking and the phone's tree (자금 흐름, spec 021)
export const fpick = ref<string | null>('hub')

export const fhi = computed(() =>
  fpick.value
    ? new Set(LINKS.filter((l) => l.from === fpick.value || l.to === fpick.value).map((l) => l.key))
    : null,
)

// lists
export const acts = ref<Record<string, Actual>>({
  gift: { amt: 100000, date: '2026-11-15', src: 'manual', memo: '' },
})

// dialogs
export const dlgA = ref(false)

export const step = ref(1)

export const ad = ref<string | null>(null)

export const toastNow = ref<{
  text: string
  link?: { label: string; to: string }
  action?: string
} | null>(null)

export const say = (x: typeof toastNow.value) => {
  toastNow.value = x
}
