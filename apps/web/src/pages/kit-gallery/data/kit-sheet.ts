export const CYC = [
  { id: 'm', label: '매달' },
  { id: 'y', label: '해마다' },
] as const

export const D_DAY = Array.from({ length: 31 }, (_, i) => [String(i + 1), `${i + 1}일`] as const)

export const D_MON = Array.from({ length: 12 }, (_, i) => [String(i + 1), `${i + 1}월`] as const)
