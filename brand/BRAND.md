# Gloss brand (use exactly; Gloss Voice must look like part of the Gloss family)

Source: the Gloss product's design tokens. Assets in this folder: `gloss-mascot.svg` (the logo
character: a page with a face and a teal underline; never redraw or add details),
`fonts/` (Schibsted Grotesk, Source Serif 4 regular and italic, SIL OFL; keep OFL.txt).

## Principles
White paper, near-black ink, and ONE teal accent that only ever means "a note for you" (a marked
term, a pinned note, the active choice). Calm, quiet, generous white space. Light theme by default;
dark only through a manual toggle. No gradients, no glow, no purple, no neon, no mustard highlights.

## Colour (light)
paper #ffffff · surface #ffffff · wash #f7f7f5 (quiet fills: chips, inputs, segmented controls)
ink #1c1c1c · ink-soft #3a3a3a · muted #5f5f5f · hairline #ececec
accent #0d6b62 · accent-ink #0a5a52 (accent text) · accent-wash #e4f2ef · accent-line #3f8a80
on-accent #ffffff · danger #9b2c2c (destructive only)
## Colour (dark, toggle only)
paper #121212 · surface #1b1b1b · ink #ececec · ink-soft #d4d4d4 · muted #a9a9a9
accent #4fbfae · accent-ink #7ad3c5 · accent-wash #163632 · accent-line #3f9c8f

## Type
UI and headlines: "Schibsted Grotesk" (heavy, tight tracking -0.018em). Reading text, transcript,
notes and answers: "Source Serif 4", 19px, line-height 1.62, measure about 66 characters.
UI text 14px; small 13.5px; caps labels with tracking 0.08em. Headline 34px, display 40px.
Indic scripts: Noto Sans/Serif Devanagari, Tamil, Telugu, Bengali, loaded only when used.

## Space and shape
4px scale (4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96). Rounded pill chips; cards with a
1px hairline border and soft radius (12-16px), almost no shadow. Marked terms: a thin teal
underline or soft accent-wash background, never a heavy highlight.

## The Gloss look, component by component (match the screenshots in `reference/`)
These are from glossreader.web.app, the product Gloss Voice belongs to. Rebuild them in our own code
so Gloss Voice is visibly the same family. `reference/01-landing-hero.jpg` is the most important.

### The mascot: Margo
Margo is the logo character (a page with a fold, two dot eyes, a small mouth, a teal swipe under it).
Files: `margo-idle.svg`, `margo-think.svg` (eyes up, two teal thought dots), `margo-happy.svg`
(closed happy eyes, teal cheeks), and `margo-hero-*.svg` (Margo holding a small note card out, as if
handing the consumer the note; on the landing it peeks over the top-right corner of the demo note
card). Only these shapes; never redraw or add details. Use moods for state: idle at rest, think while
Gloss is working on an answer, happy when the answer lands.

### Landing / home (reference/01)
- Header: small mascot + lowercase wordmark "gloss" (heavy, tight) at left; quiet text links; one black
  pill CTA ("Try the demo") at right; a moon icon for the theme.
- Left column: a huge two-line headline in Schibsted Grotesk Heavy, tight tracking, near-black, with
  a thin teal underline under the second line. A serif lead paragraph in ink-soft. Three feature rows,
  each with a tiny Margo face icon, a bold sans title and a muted sans line. A small teal underlined
  proof link. Two CTAs: black filled pill + white outlined pill. A muted note under them. A row of
  small pill chips with a teal dot ("Open with Gloss: Articles · Any link · ...").
- Right column: a "View as" segmented pill control, then a card with a real paragraph in serif with
  marked terms (teal underline + a tiny teal dot after the term), and the note card under it, with
  Margo holding a note peeking over its top-right corner.
- Sections below: big heavy headings ("See it in action"), device frames, generous space; alternate
  sections on the wash colour #f7f7f5.

### The note card (the answer card in Gloss Voice must look exactly like this)
- Small teal domain label ("Finance") at the top, then the term as a bold sans title ("Basis points").
- A row of short dashes (first one teal) + muted line ("New to you, so this note starts from zero").
- A "Background" panel on accent-wash #e4f2ef with a small "Background" label and a teal-outlined
  pill on the right ("Analogy · software"), body in sans 14px ink-soft.
- "What the author is saying" (Gloss Voice: "What the speaker is saying") with a thin left rule and
  the restatement in Source Serif italic.
- Footer: a hairline, then small quiet text actions ("Knew this", "This is wrong", "Helpful" with a
  thumbs-up), and a tiny muted "Explanation — not the author's words".
- White card, 1px hairline border, soft radius, very light shadow.

### Marked terms in text
Teal 1px underline under the term and a tiny teal dot right after it; the active term gets a soft
accent-wash background. Never a heavy highlight, never mustard.
