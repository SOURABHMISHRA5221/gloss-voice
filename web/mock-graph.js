// Mock knowledge graph and personas in the CONTRACT.md shapes (used only with ?mock=1).
// Written for the mock; the real ones are data/graph.json and data/personas.json.

export const GRAPH = {
  domains: [
    { id: "monetary-policy", label: "Monetary policy" },
    { id: "banking-loans", label: "Banking and loans" },
    { id: "investing", label: "Investing" },
    { id: "personal-finance", label: "Personal finance" },
    { id: "economy", label: "Economy" },
  ],
  concepts: [
    { id: "rbi", label: "RBI", domain: "monetary-policy", definition: "India's central bank.", prerequisites: [], aliases: ["Reserve Bank of India", "central bank"] },
    { id: "repo-rate", label: "repo rate", domain: "monetary-policy", definition: "The rate at which the RBI lends to banks for a short time.", prerequisites: ["rbi"], aliases: ["repo"] },
    { id: "monetary-policy", label: "monetary policy", domain: "monetary-policy", definition: "How the RBI steers interest rates and money supply.", prerequisites: ["rbi"], aliases: [] },
    { id: "inflation", label: "inflation", domain: "economy", definition: "Prices rising over time.", prerequisites: [], aliases: ["महंगाई"] },
    { id: "emi", label: "EMI", domain: "banking-loans", definition: "The fixed monthly payment on a loan.", prerequisites: [], aliases: ["equated monthly instalment"] },
    { id: "home-loan", label: "home loan", domain: "banking-loans", definition: "A loan to buy a house, repaid over years.", prerequisites: ["emi"], aliases: [] },
    { id: "fixed-deposit", label: "fixed deposit", domain: "personal-finance", definition: "Money kept with a bank for a fixed time at a fixed rate.", prerequisites: [], aliases: ["FD"] },
    { id: "debt-mutual-funds", label: "debt mutual funds", domain: "investing", definition: "Funds that lend money, e.g. to governments and companies.", prerequisites: [], aliases: ["debt funds"] },
    { id: "expense-ratio", label: "expense ratio", domain: "investing", definition: "The yearly fee a fund charges, as a share of your money.", prerequisites: [], aliases: [] },
    { id: "sip", label: "SIP", domain: "investing", definition: "Investing a fixed amount every month.", prerequisites: [], aliases: ["systematic investment plan"] },
    { id: "gdp", label: "GDP", domain: "economy", definition: "The value of everything a country produces in a year.", prerequisites: [], aliases: [] },
    { id: "credit-score", label: "credit score", domain: "personal-finance", definition: "A number that shows how reliably you repay loans.", prerequisites: [], aliases: ["CIBIL score"] },
  ],
};

export const PERSONAS = [
  { id: "asha", name: "Asha", role: "commerce student", label: "Asha · commerce student", think_lang: "hi", frame: "cricket",
    known: ["inflation", "rbi", "fixed-deposit", "gdp"] },
  { id: "ravi", name: "Ravi", role: "software engineer", label: "Ravi · software engineer", think_lang: "te", frame: "software",
    known: ["emi", "home-loan", "sip", "rbi", "credit-score"] },
  { id: "meena", name: "Meena", role: "first-time investor", label: "Meena · first-time investor", think_lang: "ta", frame: "running a household",
    known: ["fixed-deposit", "emi", "inflation", "home-loan"] },
];

export function conceptForTerm(term) {
  const t = String(term || "").toLowerCase();
  return GRAPH.concepts.find((c) => c.label.toLowerCase() === t || c.aliases.some((a) => a.toLowerCase() === t)) || null;
}

/** The sample as GET /api/samples/{id}?persona=... returns it. */
export function withPersona(sample, personaId) {
  const persona = PERSONAS.find((p) => p.id === personaId);
  if (!persona) return null;
  const terms = {};
  const sections = sample.sections.map((sec) => {
    const gaps = [];
    for (const t of sec.hard_terms || []) {
      const c = conceptForTerm(t);
      const gap = !c || !persona.known.includes(c.id);
      terms[t] = { concept: c ? c.id : null, domain: c ? c.domain : null, gap };
      if (gap) gaps.push(t);
    }
    return { ...sec, gaps };
  });
  return { ...sample, persona: persona.id, terms, sections };
}
