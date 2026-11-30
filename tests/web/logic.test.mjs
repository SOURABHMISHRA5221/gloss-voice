import test from "node:test";
import assert from "node:assert/strict";
const root = new URL("../../web", import.meta.url).href;
const { isResume, isSimpler, isSkip, isNoise } = await import(`${root}/intents.js`);
const { parsePasted } = await import(`${root}/paste.js`);
const { findHint } = await import(`${root}/hints.js`);

test("resume words in three languages", () => {
  for (const t of ["Okay, got it, continue", "theek hai", "theek hai, samajh gaya, aage chalo", "ठीक है", "sari, purinjidhu", "சரி"]) assert.ok(isResume(t), t);
});
test("round 3: thanks and 'understood, thanks' resume; 'no thanks' never does", () => {
  for (const t of ["understood, thanks", "ok thanks", "theek hai shukriya", "samajh gayi, thank you", "நன்றி", "అర్థమైంది", "thank you"]) assert.ok(isResume(t), t);
  assert.ok(!isResume("no thanks"));
  assert.ok(isSkip("no thanks"));
  assert.ok(!isResume("ok thanks, what is repo rate exactly?"));
});
test("round 3: speech parts stay under the TTS limit and keep sentence order", async () => {
  const { ttsParts, sentences } = await import(`${root}/speech/say.js`);
  assert.deepEqual(sentences("One. Two? तीन।"), ["One.", "Two?", "तीन।"]);
  const long = Array.from({ length: 40 }, (_, i) => `Sentence number ${i} is here.`).join(" ");
  const parts = ttsParts(long, 600);
  assert.ok(parts.length > 1 && parts.every((p) => p.length <= 600));
  assert.equal(parts.join(" "), long);
  assert.ok(ttsParts("x".repeat(1300), 600).every((p) => p.length <= 600));
});
test("questions are not commands", () => {
  assert.ok(!isResume("okay so what is repo rate exactly"));
  assert.ok(!isResume("ruko, repo rate kya hai?"));
});
test("simpler and skip", () => {
  assert.ok(isSimpler("aur simple"));
  assert.ok(isSimpler("simpler please"));
  assert.ok(!isResume("aur simple"));
  assert.ok(isSkip("skip"));
  assert.ok(isSkip("chhodo"));
  assert.ok(!isSimpler("simple interest"));
  assert.ok(!isSimpler("simple interest kya hai"));
  assert.ok(isSimpler("thoda aur simple"));
});
test("general knowledge per part, with fallback for older backends", async () => {
  const { generalKnowledgeParts } = await import(`${root}/panel.js`);
  assert.deepEqual(generalKnowledgeParts({ general_knowledge: true, general_knowledge_parts: ["why_here", "example"] }), ["why_here", "example"]);
  assert.deepEqual(generalKnowledgeParts({ general_knowledge: false, general_knowledge_parts: [] }), []);
  assert.deepEqual(generalKnowledgeParts({ general_knowledge: true }), ["example"]);
  assert.deepEqual(generalKnowledgeParts({ general_knowledge: false }), []);
  assert.deepEqual(generalKnowledgeParts({ general_knowledge_parts: ["bogus", "meaning"] }), ["meaning"]);
});
test("engine languages are whitelisted before reaching the API", async () => {
  const { apiLang } = await import(`${root}/i18n.js`);
  for (const [input, want] of [
    ["hi", "hi"], ["hi-IN", "hi"], ["ta_IN", "ta"], ["EN", "en"], ["bn", "bn"], ["mr-IN", "mr"],
    ["hinglish", "hi"], ["hi-Latn", "hi"], ["ur", "auto"], ["pa", "auto"], ["", "auto"],
    [null, "auto"], [undefined, "auto"], ["auto", "auto"], ["xx-YY", "auto"],
  ]) assert.equal(apiLang(input), want, String(input));
});
test("voice mode: Wispr Flow app by default, API engine only when the server has a key", async () => {
  const { chooseMode, offeredModes, DEFAULT_MODE } = await import(`${root}/speech/pick.js`);
  assert.equal(DEFAULT_MODE, "wispr-app");
  assert.deepEqual(offeredModes({ wisprApi: false }), ["wispr-app", "browser"]);
  assert.deepEqual(offeredModes({ wisprApi: true }), ["wispr-app", "browser", "wispr"]);
  assert.equal(chooseMode({ stored: null, wisprApi: true }), "wispr-app"); // default stays app mode
  assert.equal(chooseMode({ stored: "browser", wisprApi: false }), "browser"); // remembered
  assert.equal(chooseMode({ stored: "wispr", wisprApi: true }), "wispr");
  assert.equal(chooseMode({ stored: "wispr", wisprApi: false }), "wispr-app"); // key gone
  assert.equal(chooseMode({ stored: "text", wisprApi: false }), "wispr-app");
  assert.equal(chooseMode({ stored: "nonsense", wisprApi: false }), "wispr-app");
});
test("Telugu: language mapping", async () => {
  const { apiLang, baseLang, langTag, langName, noVoiceLine, THINK_LANGS } = await import(`${root}/i18n.js`);
  for (const v of ["te", "te-IN", "te_IN", "TE", "telugu", "Telugu"]) assert.equal(apiLang(v), "te", v);
  assert.equal(baseLang("te"), "te");
  assert.equal(langTag("te"), "te-IN");
  assert.equal(langName("te"), "Telugu");
  assert.equal(noVoiceLine("te"), "No Telugu voice on this device");
  assert.equal(noVoiceLine("ta"), "No Tamil voice on this device");
  assert.ok(THINK_LANGS.some((l) => l.code === "te" && l.label === "తెలుగు"));
});
test("Telugu: resume, simpler and skip words", () => {
  for (const t of ["sare", "సరే", "ardhamaindi", "అర్థమైంది", "konasaginchu", "కొనసాగించు", "sare, ardhamaindi", "సరే అర్థమైంది"]) {
    assert.ok(isResume(t), t);
  }
  for (const t of ["inka simple ga", "ఇంకా సింపుల్‌గా", "ఇంకా సింపుల్గా"]) assert.ok(isSimpler(t), t); // with and without ZWNJ
  for (const t of ["vaddu", "వద్దు"]) assert.ok(isSkip(t), t);
  assert.ok(!isResume("repo rate ante enti?"));
  assert.ok(!isResume("సరే, repo rate ante enti ani cheppandi"));
  assert.ok(!isSkip("tarvata emi jarugutundi"));
});
test("Telugu: pasted text is detected", () => {
  assert.equal(parsePasted("రెపో రేటు అంటే ఏమిటి? ఇది RBI నిర్ణయిస్తుంది.", "en").language, "te");
});
test("voices: no Telugu voice is detected, a te_IN voice is found", async () => {
  const { findVoice } = await import(`${root}/speech/say.js`);
  const list = [{ lang: "en-IN", name: "Google English" }, { lang: "hi-IN", name: "Google हिन्दी" }];
  assert.equal(findVoice(list, "te-IN"), null);
  assert.equal(findVoice([...list, { lang: "te_IN", name: "Telugu" }], "te-IN").name, "Telugu");
  assert.equal(findVoice(list, "hi-IN").name, "Google हिन्दी");
});
test("noise", () => {
  assert.ok(isNoise(""));
  assert.ok(isNoise("umm"));
  assert.ok(!isNoise("ye kya hai"));
});
test("paste: headings and Hindi danda", () => {
  const s = parsePasted("# Title\nपहला वाक्य। दूसरा वाक्य।\n# Two\nOne. Two? Three!", "hi");
  assert.equal(s.sections.length, 2);
  assert.equal(s.sections[0].heading, "Title");
  assert.equal(s.sections[0].sentences.length, 2);
  assert.equal(s.sections[1].sentences.length, 3);
  assert.equal(s.language, "hi");
  assert.equal(parsePasted("   ", "hi"), null);
});
test("paste: long text is cut into sections of six", () => {
  const s = parsePasted(Array.from({ length: 14 }, (_, i) => `Sentence ${i}.`).join(" "), "en");
  assert.deepEqual(s.sections.map((x) => x.sentences.length), [6, 6, 2]);
});
test("hint finds a related upcoming term once asked before", () => {
  const flat = [
    { index: 0, text: "Intro.", sectionIndex: 0 },
    { index: 1, text: "The reverse repo rate fell.", sectionIndex: 0 },
  ];
  const base = { flat, current: 0, hardTerms: ["reverse repo rate"], notedHere: [] };
  assert.deepEqual(findHint({ ...base, askedTerms: ["repo rate"] }), { term: "reverse repo rate", index: 1 });
  assert.equal(findHint({ ...base, askedTerms: [] }), null);
  assert.equal(findHint({ ...base, askedTerms: ["repo rate"], notedHere: ["reverse repo rate"] }), null);
});
