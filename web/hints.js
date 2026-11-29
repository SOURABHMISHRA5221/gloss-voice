// Proactive hint: if a sentence coming up has a hard term related to something the reader asked
// about before (same term, or sharing a meaningful word, e.g. "repo rate" -> "reverse repo rate"),
// offer a quick explanation. At most one per section; the caller tracks that.

const LOOKAHEAD = 2;
const MIN_WORD = 4;

function words(term) {
  return term.toLowerCase().split(/\s+/).filter((w) => w.length >= MIN_WORD);
}

function related(term, askedTerms) {
  const t = term.toLowerCase();
  if (askedTerms.includes(t)) return true;
  const mine = words(t);
  return askedTerms.some((a) => words(a).some((w) => mine.includes(w)));
}

/**
 * @param {object} o
 * @param {Array<{index:number,text:string,sectionIndex:number}>} o.flat
 * @param {number} o.current         index of the current sentence
 * @param {string[]} o.hardTerms     the current section's hard terms
 * @param {string[]} o.askedTerms    lower-case terms asked about before (any passage)
 * @param {string[]} o.notedHere     lower-case terms already answered in this passage
 * @param {string[]} [o.gapTerms]    terms that are gaps for the chosen persona (marked in the text)
 * @returns {{term: string, index: number} | null}
 */
export function findHint({ flat, current, hardTerms, askedTerms, notedHere, gapTerms = [] }) {
  if ((!askedTerms.length && !gapTerms.length) || !hardTerms.length) return null;
  const gaps = gapTerms.map((g) => g.toLowerCase());
  const section = flat[current]?.sectionIndex;
  const upcoming = flat.filter((s) => s.sectionIndex === section && s.index >= current && s.index <= current + LOOKAHEAD);
  const inSentence = (sentence) => hardTerms.filter((t) => sentence.text.toLowerCase().includes(t.toLowerCase()) && !notedHere.includes(t.toLowerCase()));
  // Past questions first (a related term), then the persona's gaps.
  for (const test of [(t) => askedTerms.length && related(t, askedTerms), (t) => gaps.includes(t.toLowerCase())]) {
    for (const sentence of upcoming) {
      const term = inSentence(sentence).find(test);
      if (term) return { term, index: sentence.index };
    }
  }
  return null;
}
