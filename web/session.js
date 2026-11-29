// One reading session: where you are, read aloud, ask, answer, notes, recheck, hints.
// Modes: read | busy | choose | answer | recheck | recheck-busy | recheck-reply

import { api, missingKeyName } from "./api.js";
import { findHint } from "./hints.js";
import { apiLang, baseLang, chooseLine, explainLang, hintLine, MESSAGES, noVoiceLine, recheckLine, retryLine, sayHint, voiceLang } from "./i18n.js";
import { isNoise, isResume, isSimpler, isSkip } from "./intents.js";
import * as panelView from "./panel.js";
import { createKnowledge } from "./knowledge.js";
import { renderMap } from "./persona.js";
import { applyMarks, flatten, markCurrent, markNotes, renderNotes, renderPassage, renderStuck, setActiveTerm } from "./reader.js";
import * as say from "./speech/say.js";
import { addNote, bumpStuck, loadNotes, loadStuck, stuckTerms, topStuckTopics } from "./store.js";

const LOW_CONFIDENCE = 0.45;
const MIN_RECHECK_SENTENCES = 3;
const RETRY_CODES = new Set(["empty_question", "empty_said"]);
const BUSY_CODES = new Set(["rate_limited", "daily_cap"]);

export function createSession({ el, bindAutoSend, setStatus, focusAsk, onMark = () => {} }) {
  let s = null;
  let requestSeq = 0;
  let playGen = 0;
  let unbindRecheck = null;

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
    if (sectionChanged) panelView.renderHint(el.hint);
    checkHint();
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
    if (!say.hasVoice(s.sample.language)) {
      setStatus(`${noVoiceLine(s.sample.language)}, so read aloud is off. The highlight still shows where you are.`);
      return;
    }
    pause();
    if (s.mode !== "read") backToReading({ autoplay: false });
    set({ playing: true, wasPlaying: false });
    updatePlayButton();
    const gen = playGen;
    while (gen === playGen) {
      const finished = await say.speak(s.flat[s.current].text, s.sample.language);
      if (gen !== playGen) return;
      if (!finished) {
        pause();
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
  function speakLine(text) {
    if (!text) return;
    // Stop read-aloud first (remembering it was on): otherwise the play loop sees its sentence
    // cancelled by this speech and pauses, which cancels this speech too.
    holdPlayback();
    if (say.canSpeak() && !say.hasVoice(vl())) {
      panelView.noteNoVoice(el.panel, noVoiceLine(vl()));
      return;
    }
    say.speak(text, vl());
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

  async function ask(question, { simpler = false, anchor = s.current, questionLang = "auto", heard = question } = {}) {
    holdPlayback(); // a question pauses reading at once, not when the answer arrives
    const req = ++requestSeq;
    panelView.renderHint(el.hint);
    // Never "auto": unknown means the reader's think-language (see handleUtterance).
    const qLang = apiLang(questionLang) === "auto" ? apiLang(s.prefs.thinkLang) : apiLang(questionLang);
    set({ mode: "busy", lastQuestion: question, lastAnchor: anchor, lastQuestionLang: qLang });
    panelView.showThinking(el.panel, heard);
    try {
      const res = await api.explain({
        question,
        question_lang: qLang,
        explain_lang: explainLang(s.prefs),
        context: contextFor(anchor),
        hard_terms: hardTermsFor(anchor),
        stuck_topics: topStuckTopics(loadStuck()),
        simpler,
        ...(s.kn.persona ? { persona: s.kn.persona.id } : {}),
      });
      if (req === requestSeq) showExplain(res, { simpler, anchor, heard });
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

  function showExplain(res, { simpler, anchor, heard }) {
    if (res.status === "choose" && res.choices?.length) {
      offerChoices(res.choices.slice(0, 3), heard, anchor);
      return;
    }
    set({ mode: "answer", lastAnswer: res });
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
      sayHint: sayHint(vl()),
      onResume: () => backToReading({ autoplay: true }),
      onSimpler: askSimpler,
      onReplay: () => speakLine(res.speak || res.meaning),
    });
    speakLine(res.speak || res.meaning);
    if (res.status === "answer" && res.term) {
      const notes = addNote({
        passageId: s.sample.id,
        sentenceIndex: anchor,
        sentenceId: s.flat[anchor].id,
        term: res.term,
        meaning: res.meaning,
      });
      set({ notes });
      if (!simpler) bumpStuck(res.topic, res.english_term || res.term);
      renderSide();
    }
  }

  function askSimpler() {
    if (!s.lastQuestion) return;
    ask(s.lastQuestion, { simpler: true, anchor: s.lastAnchor, questionLang: s.lastQuestionLang, heard: s.lastQuestion });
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
    panelView.showMessage(el.panel, text, { kind: "error", buttons: [textButton("Back to reading", onBack)] });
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
    panelView.renderHint(el.hint);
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
      panelView.showRecheckReply(el.panel, reply, { lang: vl(), contentLang: s.sample.language, onContinue: finishRecheck });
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
    const text = hintLine(vl(), hint.term);
    panelView.renderHint(el.hint, {
      text,
      lang: vl(),
      onYes: () => {
        holdPlayback();
        ask(hint.term, { anchor: hint.index, heard: hint.term });
      },
      onDismiss: () => panelView.renderHint(el.hint),
    });
  }

  // ---------- what was said ----------
  /** @param {{text: string, lang?: string|null, confidence?: number|null}} r */
  function handleUtterance(r, { typed = false } = {}) {
    const text = (r.text || "").trim();
    if (s.mode === "recheck-busy") return;
    if (s.mode === "recheck") {
      submitRecheck(text, r.lang);
      return;
    }
    if (isNoise(text)) {
      if (!typed) retry();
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
    ask(text, { questionLang: typed ? apiLang(s.prefs.thinkLang) : apiLang(r.lang || s.prefs.thinkLang) });
  }

  function renderSide() {
    renderNotes(el.notes, s.notes, jumpTo);
    markNotes(el.body, s.notes);
    renderStuck(el.stuck, loadStuck());
    if (el.map) renderMap(el.map, { name: s.kn.persona?.name || "", domains: s.kn.hasPersona ? s.kn.mapData() : [] });
  }

  /** New marks or persona: re-mark the text and redraw the map, keeping the reader's place. */
  function setKnowledge(knowledge) {
    set({ kn: knowledge });
    applyMarks(el.body, (t) => s.kn.isGap(t));
    renderSide();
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
      lastQuestion: null, lastAnchor: 0, lastQuestionLang: "auto", lastAnswer: null,
    };
    el.title.textContent = sample.title;
    el.title.lang = sample.language;
    renderPassage(el.body, sample, flat, jumpTo);
    applyMarks(el.body, (t) => s.kn.isGap(t));
    renderSide();
    panelView.showIdle(el.panel);
    panelView.renderHint(el.hint);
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
