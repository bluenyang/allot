// Money words of the kit (board 숫자 쓰기): ₩ first, thousands grouped, won as they are; a negative is − (U+2212) then ₩;
// a difference always has its sign (+600 · −600 · ±₩0); 만 units only in legends and narrow cells (one decimal).
export const won = (n: number) =>
  `${n < 0 ? '−₩' : '₩'}${Math.abs(Math.round(n)).toLocaleString('ko-KR')}`
export const sgn = (n: number) =>
  `${n > 0 ? '+' : n < 0 ? '−' : '±'}₩${Math.abs(Math.round(n)).toLocaleString('ko-KR')}`
/** A difference without ₩ ("+600", "−600"), as the mark's line writes it. */
export const diff = (n: number) =>
  `${n > 0 ? '+' : '−'}${Math.abs(Math.round(n)).toLocaleString('ko-KR')}`
