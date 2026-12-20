/** Texto para comparar: sin mayúsculas, sin tildes (la ñ se queda), sin signos y con espacios simples. */
export function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/ñ/g, '\u0001')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\u0001/g, 'ñ')
    .replace(/[^a-z0-9ñ]+/g, ' ')
    .trim();
}

/** Letras distintas entre dos palabras (distancia de edición), parando en cuanto pasa de max. */
export function editDistance(a: string, b: string, max = 3) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Cuántas letras mal se perdonan según lo larga que sea la palabra. */
export function typoAllowance(word: string) {
  const n = word.replace(/ /g, '').length;
  return n <= 4 ? 0 : n <= 7 ? 1 : 2;
}

/** ¿Vale lo escrito como alguna de las respuestas aceptadas? (exacto o con una errata pequeña) */
export function matchesAny(input: string, accepted: string[]) {
  const x = norm(input);
  if (!x) return false;
  return accepted.some((a) => {
    const y = norm(a);
    return y === x || (y.length > 0 && editDistance(x, y, 2) <= typoAllowance(y));
  });
}
