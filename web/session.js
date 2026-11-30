// One reading session: where you are, read aloud, ask, answer, notes, recheck, hints.
// Modes: read | busy | choose | answer | recheck | recheck-busy | recheck-reply

import { api, missingKeyName } from "./api.js";
import { findHint } from "./hints.js";
import { apiLang, baseLang, chooseLine, explainLang, hintLine, MESSAGES, noVoiceLine, recheckLine, retryLine, sayHint, voiceLang } from "./i18n.js";
import { isNoise, isResume, isSimpler, isSkip } from "./intents.js";
import * as panelView from "./panel.js";
import { createKnowledge } from "./knowledge.js";
import { renderMap } from "./persona.js";
import { renderRecs } from "./recs.js";
import { applyMarks, flatten, markCurrent, markNotes, renderInlineHint, renderNotes, renderPassage, renderStuck, setActiveTerm } from "./reader.js";
import * as say from "./speech/say.js";
import { addNote, bumpStuck, loadAudio, loadNotes, loadStuck, saveAudio, stuckTerms, topStuckTopics } from "./store.js";

const LOW_CONFIDENCE = 0.45;
const MIN_RECHECK_SENTENCES = 3;
const RETRY_CODES = new Set(["empty_question", "empty_said"]);
const BUSY_CODES = new Set(["rate_limited", "daily_cap"]);

export function createSession({ el, bindAutoSend, setStatus, focusAsk, onMark = () => {}, recsEnabled = () => false }) {
  let s = null;
  let requestSeq = 0;
  let playGen = 0;
  let unbindRecheck = null;
  let audioPrefs = loadAudio();
  say.setRate(audioPrefs.rate);
  // The card's read-aloud buttons follow the speech state (natural voice or browser voice).
  say.onState((state) => {
    if (s) panelView.updateAudioBar(el.panel, state);
  });

  const set = (patch) => {
    s = { ...s, ...patch };
  };
  const vl = () => voiceLang(s.prefs);
  const section = (i) => s.sample.sections[i];

  // ---------- where you are ----------
  function contextFor(anchor) {
    return s.flat.slice(Math.max(0, anchor - 2), anchor + 1).map((x) => x.text);
  }

  function hardTermsFor(anchor) {
    const secs = new Set(s.flat.slice(Math.max(0, anchor - 2), anchor + 1).map((x) => x.sectionIndex));
    return [...new Set([...secs].flatMap((i) => section(i).hard_terms || []))];
  }

  function termsNear(anchor) {
    const ctx = contextFor(anchor).join(" ").toLowerCase();
    return hardTermsFor(anchor).filter((t) => ctx.includes(t.toLowerCase()));
  }

  function setCurrent(index, { scroll = true } = {}) {
    const i = Math.max(0, Math.min(s.flat.length - 1, index));
    const sectionChanged = s.flat[i].sectionIndex !== s.flat[s.current].sectionIndex;
    set({ current: i });
    markCurrent(el.body, i, { scroll });
    if (sectionChanged) renderInlineHint(el.body, null);
    checkHint();
    maybeShowNext();
  }

  // ---------- read aloud ----------
  function updatePlayButton() {
    el.play.textContent = s.playing ? "Pause" : "Read aloud";
    el.play.setAttribute("aria-pressed", String(s.playing));
  }

  function pause() {
    playGen += 1;
    if (s.playing) set({ playing: false });
    say.cancel();
    updatePlayButton();
  }

  async function play() {
    if (!say.canSpeak()) {
      setStatus("This browser can't read aloud; the highlighted sentence still shows where you are.");
      return;
    }
    const noVoice = () => setStatus(`${noVoiceLine(s.sample.language)}, so read aloud is off. The highlight still shows where you are.`);
    if (!say.hasVoice(s.sample.language)) {
      noVoice();
      return;
    }
    pause();
    if (s.mode !== "read") backToReading({ autoplay: false });
    set({ playing: true, wasPlaying: false });
    updatePlayButton();
    const gen = playGen;
    while (gen === playGen) {
      say.prefetch(s.flat[s.current + 1]?.text, s.sample.language); // next sentence plays without a gap
      const result = await say.speak(s.flat[s.current].text, s.sample.language);
      if (gen !== playGen) return;
      if (result !== "done") {
        pause();
        if (result === "novoice") noVoice();
        return;
      }
      // advance() may start a recheck, which pauses (bumping playGen) and speaks its prompt;
      // pausing again here would cancel that prompt.
      if (!advance()) {
        if (gen === playGen) pause();
        return;
      }
    }
  }

  function togglePlay() {
    if (s.playing) pause();
    else play();
  }

  // Moves to the next sentence; at a section end it offers the recheck instead. False = stop.
  function advance() {
    const cur = s.flat[s.current];
    if (cur.isSectionEnd && shouldRecheck(cur.sectionIndex)) {
      startRecheck(cur.sectionIndex);
      return false;
    }
    if (s.current >= s.flat.length - 1) return false;
    setCurrent(s.current + 1);
    return true;
  }

  function holdPlayback() {
    if (s.playing) set({ wasPlaying: true });
    pause();
  }

  // ---------- asking ----------
  // Speaks in the explanation language; with no voice for it, a small note says so (text is on screen).
  // `force` = the reader pressed Listen; otherwise only when "Read answers aloud" is on.
  async function speakLine(text, { force = false } = {}) {
    if (!text) return;
    // Stop read-aloud first (remembering it was on): otherwise the play loop sees its sentence
    // cancelled by this speech and pauses, which cancels this speech too.
    holdPlayback();
    if (!force && !audioPrefs.readAnswers) return;
    if (say.canSpeak() && !say.hasVoice(vl())) {
      panelView.noteNoVoice(el.panel, noVoiceLine(vl()));
      return;
    }
    const result = await say.speak(text, vl());
    if (result === "novoice" && s) panelView.noteNoVoice(el.panel, noVoiceLine(vl()));
  }

  /** The card's read-aloud controls; `text` is what Listen reads. */
  function audioControls(text) {
    return {
      speech: say.speechState(),
      readAnswers: audioPrefs.readAnswers,
      rate: audioPrefs.rate,
      onListen: () => speakLine(text, { force: true }),
      onPause: () => say.pause(),
      onResume: () => say.resume(),
      onStop: () => say.cancel(),
      onAuto: (on) => {
        audioPrefs = saveAudio({ readAnswers: on });
        if (!on) say.cancel();
      },
      onRate: (r) => {
        audioPrefs = saveAudio({ rate: r });
        say.setRate(r);
      },
    };
  }

  // "Didn't catch that". Doesn't move focus into the text box, so Space keeps working as push-to-talk.
  function retry() {
    if (s.mode === "recheck" || s.mode === "recheck-busy") renderRecheck();
    if (s.mode === "recheck" || s.mode === "recheck-reply") {
      setStatus(retryLine(vl()));
      speakLine(retryLine(vl()));
      return;
    }
    set({ mode: "read" });
    panelView.showMessage(el.panel, retryLine(vl()), {
      lang: vl(),
      buttons: [textButton("Type instead", () => focusAsk(true))],
    });
    speakLine(retryLine(vl()));
  }

  function textButton(label, onclick) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "btn ghost";
    b.textContent = label;
    b.addEventListener("click", onclick);
    return b;
  }

  // `term` = a term note (the reader clicked an underlined term): quiet, explained for that sentence.
  async function ask(question, { simpler = false, anchor = s.current, questionLang = "auto", heard = question, term = null, dictated = false } = {}) {
    holdPlayback(); // a question pauses reading at once, not when the answer arrives
    const req = ++requestSeq;
    renderInlineHint(el.body, null);
    // Never "auto": unknown means the reader's think-language (see handleUtterance).
    const qLang = apiLang(questionLang) === "auto" ? apiLang(s.prefs.thinkLang) : apiLang(questionLang);
    set({ mode: "busy", lastQuestion: question, lastAnchor: anchor, lastQuestionLang: qLang, lastTerm: term });
    panelView.showThinking(el.panel, heard, { label: term ? "Note for" : "You asked", dictated });
    try {
      const res = await api.explain({
        question,
        question_lang: qLang,
        explain_lang: explainLang(s.prefs),
        context: contextFor(anchor),
        hard_terms: hardTermsFor(anchor),
        stuck_topics: topStuckTopics(loadStuck()),
        simpler,
        ...(term ? { term } : {}),
        ...(s.kn.persona ? { persona: s.kn.persona.id } : {}),
      });
      if (req === requestSeq) showExplain(res, { simpler, anchor, heard, quiet: Boolean(term) && !simpler });
    } catch (err) {
      if (req === requestSeq) apiFailed(err, () => backToReading({ autoplay: false }));
    }
  }

  function offerChoices(choices, heard, anchor) {
    set({ mode: "choose" });
    panelView.showChoices(el.panel, {
      prompt: chooseLine(vl()),
      lang: vl(),
      heard,
      choices,
      onPick: (c) => ask(c, { anchor, questionLang: s.lastQuestionLang || "auto", heard: c }),
      onCancel: () => backToReading({ autoplay: false }),
    });
    speakLine(chooseLine(vl()));
  }

  function showExplain(res, { simpler, anchor, heard, quiet = false }) {
    if (res.status === "choose" && res.choices?.length) {
      offerChoices(res.choices.slice(0, 3), heard, anchor);
      return;
    }
    // "understood, thanks" caught by the server: same as our own resume intent.
    if (res.status === "resume") {
      backToReading({ autoplay: true });
      return;
    }
    // Not in this text: a short message, never an empty note card.
    if (res.status === "not_in_content" || !(res.meaning || res.why_here || res.example)) {
      const text = res.speak || res.meaning || MESSAGES.notInContent;
      set({ mode: "read" });
      panelView.showMessage(el.panel, text, { lang: vl(), buttons: [textButton("Back to reading", () => backToReading({ autoplay: false }))] });
      if (!quiet) speakLine(text);
      return;
    }
    renderNote(res, { simpler, anchor, quiet });
    if (res.status === "answer" && res.term) {
      const notes = addNote({
        passageId: s.sample.id,
        sentenceIndex: anchor,
        sentenceId: s.flat[anchor].id,
        term: res.term,
        meaning: res.meaning,
        answer: res,
      });
      set({ notes });
      if (!simpler) bumpStuck(res.topic, res.english_term || res.term);
      renderSide();
      if (el.nextPanel && !el.nextPanel.hidden) maybeShowNext(); // a new gap: refresh What's next if it's showing
    }
  }

  /** The note card for an answer: fresh (spoken unless quiet) or a saved note opened again (silent). */
  function renderNote(res, { simpler = false, anchor = s.current, quiet = false, revisit = false }) {
    set({ mode: "answer", lastAnswer: res, lastAnchor: anchor });
    const termText = res.english_term || res.term || "";
    const concept = res.concept || s.kn.conceptFor(termText) || s.kn.conceptFor(res.term);
    const choose = (value) => () => {
      onMark(concept, value);
      panelView.setNoteMark(el.panel, value);
    };
    setActiveTerm(el.body, termText);
    panelView.showAnswer(el.panel, res, {
      note: {
        domain: concept ? s.kn.domainLabel(concept, "") : "",
        isGap: s.kn.isGap(termText),
        frame: s.kn.persona?.frame || null,
        canMark: Boolean(concept && s.kn.hasPersona),
        mark: concept ? s.kn.markOf(concept) : null,
        onKnew: choose("known"),
        onNew: choose("new"),
      },
      lang: vl(),
      contentLang: s.sample.language,
      simpler,
      revisit,
      sayHint: sayHint(vl()),
      onResume: () => backToReading({ autoplay: !revisit }),
      onSimpler: s.lastQuestion || s.lastTerm ? askSimpler : null,
      audio: audioControls(res.speak || res.meaning),
    });
    if (!quiet && !revisit) speakLine(res.speak || res.meaning);
    loadLearnMore(res.english_term || res.term);
  }

  /** A saved note opens its full card again (older notes without the answer show their summary). */
  function openNote(n) {
    if (!n) return;
    requestSeq += 1; // an answer still in flight must not replace this card
    unbindRecheckBox();
    const wasPlaying = s.playing;
    pause();
    if (wasPlaying) set({ wasPlaying: true });
    renderInlineHint(el.body, null);
    setCurrent(n.sentenceIndex);
    const res = n.answer || { status: "answer", term: n.term, english_term: n.term, meaning: n.summary };
    set({ lastQuestion: null, lastTerm: n.term, lastQuestionLang: apiLang(s.prefs.thinkLang) });
    renderNote(res, { anchor: n.sentenceIndex, revisit: true });
  }

  function openPinned(index) {
    const here = s.notes.filter((n) => n.sentenceIndex === index).sort((a, b) => (b.at || 0) - (a.at || 0));
    openNote(here[0]);
  }

  // ---------- suggestions: Learn more (note card), What's next (end of lesson, after a recheck) ----------
  const learnCache = new Map();
  let nextKey = null;
  let nextPromise = null;
  const NEXT_INTRO = "For the ideas you found new in this lesson.";
  const recsLang = () => s.prefs.thinkLang || "en";
  const isPasted = () => String(s.sample.id || "").startsWith("paste-");

  async function loadLearnMore(term) {
    const slot = el.panel.querySelector(".learn-more");
    if (!slot || !term || !recsEnabled()) return;
    const key = `${term.toLowerCase()}|${recsLang()}`;
    if (!learnCache.has(key)) {
      const p = api.learnMore({ term, lang: recsLang(), persona: s.kn.persona?.id })
        .then((r) => r.items || [])
        .catch(() => {
          learnCache.delete(key); // a 429 or network blip: try again next time
          return [];
        });
      learnCache.set(key, p);
    }
    const items = await learnCache.get(key);
    if (slot.isConnected) renderRecs(slot, { items }, { title: "Learn more", compact: true, max: 3, headingLevel: "h3" });
  }

  /** Terms only (never question text): what they asked about, newest first, then what they marked "This is new". */
  function nextTerms() {
    const asked = [...s.notes].sort((a, b) => (b.at || 0) - (a.at || 0)).map((n) => n.term);
    const hard = s.sample.sections.flatMap((sec) => sec.hard_terms || []);
    const markedNew = hard.filter((t) => {
      const concept = s.kn.conceptFor(t);
      return concept && s.kn.markOf(concept) === "new";
    });
    return [...new Set([...asked, ...markedNew])].slice(0, 6);
  }

  /** Loads (once per reader, language and set of terms) and shows What's next at the end of the passage. */
  async function showNext() {
    if (!recsEnabled() || !el.nextPanel || isPasted()) return [];
    const terms = nextTerms();
    const key = [s.sample.id, s.kn.persona?.id || "", recsLang(), terms.join(",")].join("|");
    if (key === nextKey) return nextPromise;
    nextKey = key;
    nextPromise = api.next({ sample: s.sample.id, persona: s.kn.persona?.id, terms, lang: recsLang() })
      .then((r) => r.items || [])
      .catch(() => []);
    if (!el.nextPanel.dataset.key) renderRecs(el.nextPanel, { loading: true }, { title: "What's next" });
    const items = await nextPromise;
    if (!s || key !== nextKey) return items;
    el.nextPanel.dataset.key = key;
    renderRecs(el.nextPanel, { items }, { title: "What's next", intro: NEXT_INTRO });
    return items;
  }

  function maybeShowNext() {
    if (s.flat[s.current].sectionIndex === s.sample.sections.length - 1) showNext();
  }

  function explainTerm(term, index) {
    if (!term || s.mode === "recheck-busy") return;
    unbindRecheckBox();
    const wasPlaying = s.playing;
    setCurrent(index, { scroll: false });
    if (wasPlaying) set({ wasPlaying: true });
    ask(term, { anchor: index, heard: term, term, questionLang: apiLang(s.prefs.thinkLang) });
  }

  function askSimpler() {
    const question = s.lastQuestion || s.lastTerm;
    if (!question) return;
    ask(question, { simpler: true, anchor: s.lastAnchor, questionLang: s.lastQuestionLang, heard: question, term: s.lastTerm });
  }

  function apiFailed(err, onBack) {
    if (RETRY_CODES.has(err.code)) {
      retry();
      return;
    }
    set({ mode: s.mode.startsWith("recheck") ? "recheck-reply" : "read" });
    if (err.code === "key_not_set") {
      panelView.showKeyNotSet(el.panel, missingKeyName(err), onBack);
      return;
    }
    // Rate limit and daily cap (public deploy) are a calm "busy", not an error; reading and notes carry on.
    if (BUSY_CODES.has(err.code)) {
      panelView.showMessage(el.panel, MESSAGES.busy, { kind: "busy", buttons: [textButton("Back to reading", onBack)] });
      return;
    }
    const text =
      err.code === "offline" ? MESSAGES.offline
      : err.code === "server_down" ? MESSAGES.serverDown
      : err.code === "model_error" ? "The answer service had a problem. Try asking again."
      : "Couldn't get an answer just now. Try again in a moment.";
    // A question that failed can be sent again in one tap (also covers a dictation that got no answer).
    const canRetry = !s.mode.startsWith("recheck") && (s.lastQuestion || s.lastTerm);
    panelView.showMessage(el.panel, text, {
      kind: "error",
      buttons: [canRetry ? textButton("Try again", retryLast) : null, textButton("Back to reading", onBack)],
    });
  }

  function retryLast() {
    const question = s.lastQuestion || s.lastTerm;
    if (!question) return;
    ask(question, { anchor: s.lastAnchor, questionLang: s.lastQuestionLang, heard: question, term: s.lastTerm });
  }

  // ---------- resume ----------
  function backToReading({ autoplay }) {
    requestSeq += 1;
    say.cancel();
    unbindRecheckBox();
    const resumePlay = autoplay && s.wasPlaying;
    set({ mode: "read", wasPlaying: false });
    setActiveTerm(el.body, null);
    panelView.showIdle(el.panel);
    checkHint();
    if (resumePlay) play();
  }

  // ---------- recheck ----------
  function shouldRecheck(sectionIndex) {
    const sec = section(sectionIndex);
    const enough = sec.sentences.length >= MIN_RECHECK_SENTENCES || (sec.key_points || []).length > 0;
    return enough && !s.rechecked.includes(sectionIndex);
  }

  function startRecheck(sectionIndex) {
    requestSeq += 1; // a question still in flight must not replace the recheck panel
    holdPlayback();
    renderInlineHint(el.body, null);
    set({ recheckSection: sectionIndex, rechecked: [...s.rechecked, sectionIndex] });
    renderRecheck();
    speakLine(recheckLine(vl()));
  }

  function renderRecheck() {
    set({ mode: "recheck" });
    const input = panelView.showRecheck(el.panel, {
      prompt: recheckLine(vl()),
      lang: vl(),
      onSubmit: (text) => submitRecheck(text, null),
      onSkip: finishRecheck,
    });
    input.addEventListener("focus", holdPlayback);
    unbindRecheckBox();
    unbindRecheck = bindAutoSend?.(input, { send: (text) => submitRecheck(text, null) }) ?? null;
  }

  // autosend.js polls a bound box until unbound; drop it once that recheck box is gone.
  function unbindRecheckBox() {
    if (typeof unbindRecheck === "function") unbindRecheck();
    unbindRecheck = null;
  }

  async function submitRecheck(text, lang) {
    if (s.mode !== "recheck") return;
    holdPlayback();
    if (isSkip(text) || isResume(text)) {
      finishRecheck();
      return;
    }
    if (isNoise(text)) {
      retry();
      return;
    }
    const sec = section(s.recheckSection);
    const req = ++requestSeq;
    unbindRecheckBox();
    set({ mode: "recheck-busy" });
    panelView.showThinking(el.panel, text);
    try {
      const reply = await api.recheck({
        said: text,
        lang: apiLang(lang || s.prefs.thinkLang),
        explain_lang: explainLang(s.prefs),
        key_points: sec.key_points || [],
        section_text: sec.sentences.map((x) => x.text).join(" "),
      });
      if (req !== requestSeq) return;
      set({ mode: "recheck-reply" });
      panelView.showRecheckReply(el.panel, reply, { lang: vl(), contentLang: s.sample.language, onContinue: finishRecheck, audio: audioControls(reply.speak) });
      showNext().then((items) => {
        const slot = el.panel.querySelector(".next-inline");
        if (slot?.isConnected) renderRecs(slot, { items }, { title: "What's next", compact: true, max: 3, headingLevel: "h3" });
      });
      speakLine(reply.speak);
    } catch (err) {
      if (req === requestSeq) apiFailed(err, finishRecheck);
    }
  }

  function finishRecheck() {
    const last = s.flat.filter((x) => x.sectionIndex === s.recheckSection).at(-1);
    const resumePlay = s.wasPlaying;
    backToReading({ autoplay: false });
    if (last && last.index < s.flat.length - 1) {
      setCurrent(last.index + 1);
      if (resumePlay) play();
    } else {
      setStatus("You've reached the end. Your notes stay here for next time.");
    }
  }

  // ---------- hints ----------
  function checkHint() {
    if (!s || s.mode !== "read") return;
    const sectionIndex = s.flat[s.current].sectionIndex;
    if (s.hinted.includes(sectionIndex)) return;
    const hint = findHint({
      flat: s.flat,
      current: s.current,
      hardTerms: section(sectionIndex).hard_terms || [],
      askedTerms: stuckTerms(loadStuck()),
      notedHere: s.notes.map((n) => n.term.toLowerCase()),
      gapTerms: s.kn.hasPersona ? (section(sectionIndex).hard_terms || []).filter((t) => s.kn.isGap(t)) : [],
    });
    if (!hint) return;
    set({ hinted: [...s.hinted, sectionIndex] });
    renderInlineHint(el.body, {
      index: hint.index,
      text: hintLine(vl(), hint.term),
      lang: vl(),
      onYes: () => {
        holdPlayback();
        ask(hint.term, { anchor: hint.index, heard: hint.term, term: hint.term });
      },
      onDismiss: () => renderInlineHint(el.body, null),
    });
  }

  // ---------- what was said ----------
  /** @param {{text: string, lang?: string|null, confidence?: number|null}} r */
  function handleUtterance(r, { typed = false, dictated = false } = {}) {
    const text = (r.text || "").trim();
    if (s.mode === "recheck-busy") {
      if (text) setStatus("Still checking what you said; ask again in a moment.");
      return;
    }
    if (s.mode === "recheck") {
      submitRecheck(text, r.lang);
      return;
    }
    if (isNoise(text)) {
      if (!typed || dictated) retry(); // dictation that came out empty says so, never silence
      return;
    }
    if ((s.mode === "answer" || s.mode === "choose" || s.mode === "recheck-reply" || s.mode === "read") && isResume(text)) {
      if (s.mode === "recheck-reply") finishRecheck();
      else if (s.mode === "read") play();
      else backToReading({ autoplay: true });
      return;
    }
    if (s.mode === "answer" && isSimpler(text)) {
      askSimpler();
      return;
    }
    // "Skip always works": close whatever is open without restarting playback.
    if (isSkip(text) && s.mode !== "read") {
      if (s.mode === "recheck-reply") finishRecheck();
      else backToReading({ autoplay: false });
      return;
    }
    if (isSkip(text)) return;
    if (!typed && r.confidence !== null && r.confidence !== undefined && r.confidence < LOW_CONFIDENCE) {
      const candidates = termsNear(s.current).slice(-3).reverse();
      if (candidates.length >= 2) {
        set({ lastQuestionLang: apiLang(r.lang) });
        offerChoices(candidates, text, s.current);
        return;
      }
    }
    // Typed and Wispr-dictated text has no detected language: send the reader's think-language.
    // Sending "auto" with explain_lang "mix" made the server answer in Hinglish for every reader.
    ask(text, { questionLang: typed ? apiLang(s.prefs.thinkLang) : apiLang(r.lang || s.prefs.thinkLang), dictated });
  }

  function renderSide() {
    renderNotes(el.notes, s.notes, openNote);
    markNotes(el.body, s.notes, openPinned);
    renderStuck(el.stuck, loadStuck());
    if (el.map) renderMap(el.map, { name: s.kn.persona?.name || "", domains: s.kn.hasPersona ? s.kn.mapData() : [] });
  }

  /** New marks or persona: re-mark the text and redraw the map, keeping the reader's place. */
  function setKnowledge(knowledge) {
    set({ kn: knowledge });
    applyMarks(el.body, (t) => s.kn.isGap(t));
    renderSide();
    if (el.nextPanel && !el.nextPanel.hidden) maybeShowNext();
  }

  function jumpTo(index) {
    const wasPlaying = s.playing;
    pause();
    setCurrent(index);
    el.body.querySelector(`.sentence[data-index="${index}"]`)?.focus({ preventScroll: true });
    if (wasPlaying) play();
  }

  // ---------- lifecycle ----------
  function open(sample, prefs, { knowledge = null, at = 0 } = {}) {
    const flat = flatten(sample);
    s = {
      kn: knowledge || createKnowledge({ persona: null, graph: null, sample }),
      sample, prefs, flat, current: 0, mode: "read", playing: false, wasPlaying: false,
      notes: loadNotes(sample.id), rechecked: [], hinted: [], recheckSection: null,
      lastQuestion: null, lastTerm: null, lastAnchor: 0, lastQuestionLang: "auto", lastAnswer: null,
    };
    el.title.textContent = sample.title;
    el.title.lang = sample.language;
    renderPassage(el.body, sample, flat, jumpTo, { onTerm: explainTerm });
    nextKey = null;
    if (el.nextPanel) {
      el.nextPanel.hidden = true;
      el.nextPanel.replaceChildren();
      delete el.nextPanel.dataset.key;
    }
    applyMarks(el.body, (t) => s.kn.isGap(t));
    renderSide();
    panelView.showIdle(el.panel);
    panelView.renderHint(el.hint);
    renderInlineHint(el.body, null);
    updatePlayButton();
    setCurrent(Math.min(at, flat.length - 1), { scroll: at > 0 });
  }

  function close() {
    requestSeq += 1;
    pause();
    s = null;
  }

  return {
    open,
    close,
    togglePlay,
    next: () => {
      if (!s) return;
      const was = s.playing;
      pause();
      if (advance() && was) play();
    },
    prev: () => {
      if (!s) return;
      const was = s.playing;
      pause();
      setCurrent(s.current - 1);
      if (was) play();
    },
    holdPlayback: () => s && holdPlayback(),
    onListenStart: () => {
      if (!s) return;
      holdPlayback();
      say.cancel();
      // A new question supersedes one still in flight, so its answer won't talk over the mic.
      if (s.mode === "busy") {
        requestSeq += 1;
        set({ mode: "read" });
      }
      // Recheck and its reply keep their panel (live text shows under the prompt; Continue stays reachable).
      if (s.mode !== "recheck" && s.mode !== "recheck-reply" && s.mode !== "recheck-busy") panelView.showListening(el.panel);
    },
    onInterim: (t) => {
      if (!s) return;
      // Never write live text into a typing box: autosend.js watches those and would send
      // mid-hold. The spoken answer is submitted once, on release, via handleUtterance.
      if (s.mode === "recheck") panelView.updateRecheckLive(el.panel, t);
      else if (!s.mode.startsWith("recheck")) panelView.updateListening(el.panel, t);
    },
    onListenCancel: () => {
      if (s && (s.mode === "read" || s.mode === "answer" || s.mode === "choose")) backToReading({ autoplay: false });
    },
    handleUtterance: (r, o) => s && handleUtterance(r, o),
    startOptions: () => {
      if (!s) return { lang: "en", contextTerms: [] };
      return {
        lang: baseLang(s.prefs.thinkLang),
        contextTerms: [...new Set([...hardTermsFor(s.current), ...stuckTerms(loadStuck()).slice(0, 20)])],
        contextText: contextFor(s.current).join(" "),
      };
    },
    isActive: () => Boolean(s),
    setKnowledge: (k) => s && setKnowledge(k),
    currentIndex: () => (s ? s.current : 0),
    /** The open recheck box, if a recheck is waiting for an answer; else null (use the question box). */
    dictationBox: () => (s && s.mode === "recheck" ? el.panel.querySelector("#recheck-input") : null),
  };
}
