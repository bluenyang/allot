import pretendardLicense from 'pretendard/dist/LICENSE.txt?url&no-inline'

// The font faces are in styles/fonts.css; the licence of Pretendard (SIL OFL 1.1) goes into the build next to the font
// and is linked from the page (spec 007 S-1, spec 019 S-2).
const licence = document.createElement('link')
licence.rel = 'license'
licence.href = pretendardLicense
document.head.appendChild(licence)
