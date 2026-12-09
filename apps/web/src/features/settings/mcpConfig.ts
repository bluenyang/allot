import { computed, ref } from 'vue'

import { t } from '../../i18n'

// spec 015 S-11: the root /mcp takes keys and OAuth; /api/mcp keeps taking keys.
export const url = `${window.location.origin}/mcp`
export const oldUrl = `${window.location.origin}/api/mcp`

/** 앱에 넣을 설정: the JSON an app takes, OAuth or key. */
export function useAppConfig() {
  const cfg = ref<'oauth' | 'key'>('oauth')
  const CFGS = computed(() => [
    { id: 'oauth' as const, label: 'OAuth' },
    { id: 'key' as const, label: t('settingsAi.apiKey') },
  ])
  const cfgText = computed(() =>
    cfg.value === 'oauth'
      ? JSON.stringify({ mcpServers: { allot: { url } } }, null, 2)
      : JSON.stringify(
          {
            mcpServers: {
              allot: { url, headers: { Authorization: `Bearer ${t('settingsAi.keyPh')}` } },
            },
          },
          null,
          2,
        ),
  )
  return { cfg, CFGS, cfgText }
}
