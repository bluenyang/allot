// worker F (설정 · 관리): a section menu whose 일반 is shown, a 준비 중 section, a code box, a month grid with two days
// marked, theme cards with icons
export const SNAV = [
  { id: 'general', label: '일반', icon: 'sliders' as const, to: '/_kit' },
  { id: 'theme', label: '테마', icon: 'sun' as const, to: '/_kit' },
  { id: 'ai', label: 'AI·연동', icon: 'link' as const, to: '/_kit' },
  { id: 'notify', label: '알림', icon: 'bell' as const, soon: true },
]

export const CBOX =
  '{\n  "mcpServers": {\n    "allot": {\n      "url": "https://allot.example.com/mcp"\n    }\n  }\n}'

export const MGRID = (month: string) => [
  { date: `${month}-03`, title: '개천절' },
  { date: `${month}-09`, title: '한글날' },
]

export const MGNAME = (month: string) => `${month.slice(0, 4)}년 ${Number(month.slice(5, 7))}월`

export const KMODES = [
  { id: 'light' as const, label: '라이트', desc: '밝은 바탕', icon: 't-sun' as const },
  { id: 'dark' as const, label: '다크', desc: '어두운 바탕', icon: 't-moon' as const },
  {
    id: 'system' as const,
    label: '시스템',
    desc: '기기 설정을 따라요',
    icon: 't-monitor' as const,
  },
]
