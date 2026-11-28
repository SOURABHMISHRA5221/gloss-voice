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
 * @returns {{term: string, index: number} | null}
 */
export function findHint({ flat, current, hardTerms, askedTerms, notedHere }) {
  if (!askedTerms.length || !hardTerms.length) return null;
  const section = flat[current]?.sectionIndex;
  const upcoming = flat.filter((s) => s.sectionIndex === section && s.index >= current && s.index <= current + LOOKAHEAD);
  for (const sentence of upcoming) {
    const text = sentence.text.toLowerCase();
    const term = hardTerms.find(
      (t) => text.includes(t.toLowerCase()) && !notedHere.includes(t.toLowerCase()) && related(t, askedTerms),
    );
    if (term) return { term, index: sentence.index };
  }
  return null;
}
