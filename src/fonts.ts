import pretendardLicense from 'pretendard/dist/LICENSE.txt?url&no-inline'
// Bundled fonts (spec 007 S-1, spec 019 S-2): no request to a font CDN. Loaded as their own chunk so
// the font does not block the first paint; until then the system font shows.
// UI: Pretendard, the variable woff2 (weights 45–920, SIL OFL 1.1) from the `pretendard` package,
// served by this app; its licence goes into the build next to it. Codes and dates: IBM Plex Mono.
import pretendard from 'pretendard/dist/web/variable/woff2/PretendardVariable.woff2?url'

import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'

const face = document.createElement('style')
face.id = 'allot-font'
face.textContent = `@font-face{font-family:'Pretendard';src:url(${pretendard}) format('woff2-variations'),url(${pretendard}) format('woff2');font-weight:45 920;font-style:normal;font-display:swap}`
document.head.appendChild(face)

const licence = document.createElement('link')
licence.rel = 'license'
licence.href = pretendardLicense
document.head.appendChild(licence)
