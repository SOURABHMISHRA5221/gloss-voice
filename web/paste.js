// Turns pasted text into the same shape as a sample: sections of sentences. Lines starting with
// "#" become headings; without headings, a new section starts every few sentences so the recheck
// still happens. Pasted text has no key points or hard terms; the server works from the text.

const MAX_CHARS = 20000;
const SENTENCES_PER_SECTION = 6;
const SENTENCE_RE = /[^.!?।॥\n]+(?:[.!?।॥]+["'”’)\]]*|$)/g;

function detectLanguage(text, thinkLang) {
  if (/[஀-௿]/.test(text)) return "ta";
  if (/[ఀ-౿]/.test(text)) return "te";
  if (/[ঀ-৿]/.test(text)) return "bn";
  if (/[ऀ-ॿ]/.test(text)) return thinkLang === "mr" ? "mr" : "hi";
  return "en";
}

function splitSentences(paragraph) {
  return (paragraph.match(SENTENCE_RE) || []).map((s) => s.trim()).filter((s) => s.length > 1);
}

function hash(text) {
  let h = 0;
  for (let i = 0; i < text.length; i += 1) h = (h * 31 + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

function chunk(list, size) {
  const out = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/** Returns a sample-shaped object, or null when there is nothing readable. */
export function parsePasted(raw, thinkLang) {
  const text = (raw || "").slice(0, MAX_CHARS).trim();
  if (!text) return null;

  const blocks = [];
  let currentBlock = { heading: "", sentences: [] };
  for (const line of text.split(/\r?\n/)) {
    const heading = /^#+\s*(.+)$/.exec(line.trim());
    if (heading) {
      if (currentBlock.sentences.length || currentBlock.heading) blocks.push(currentBlock);
      currentBlock = { heading: heading[1].trim(), sentences: [] };
    } else {
      currentBlock = { ...currentBlock, sentences: [...currentBlock.sentences, ...splitSentences(line)] };
    }
  }
  blocks.push(currentBlock);

  const sections = blocks
    .filter((b) => b.sentences.length)
    .flatMap((b) => chunk(b.sentences, SENTENCES_PER_SECTION).map((sentences, i) => ({ heading: i === 0 ? b.heading : "", sentences })))
    .map((b, si) => ({
      id: `s${si + 1}`,
      heading: b.heading,
      sentences: b.sentences.map((t, i) => ({ id: `s${si + 1}-${i + 1}`, text: t })),
      key_points: [],
      hard_terms: [],
    }));
  if (!sections.length) return null;

  return {
    id: `paste-${hash(text)}`,
    title: sections[0].heading || "Your text",
    language: detectLanguage(text, thinkLang),
    kind: "article",
    sections,
  };
}
