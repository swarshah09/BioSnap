# Accessibility & voice guidance

Target: WCAG 2.2 AA principles, with **voice** as a first-class feature for farmers who may not read lengthy text.

## Voice guidance (`apps/web/src/voice`)

| Requirement | Implementation |
|---|---|
| Speaker button on page intros, steps, results, prices, statuses, errors | `<SpeakButton k="i18n.key"/>` or `text=`; always has an `aria-label` |
| Contextual button explanations | `<Explain id="requestPickup">` shows five answers – *what it does, what happens next, can I undo it, is it a financial commitment, what I need* – and can read them aloud |
| Controls: play, pause, stop, replay, speed, voice choice, read page | `VoicePanel` (header "Voice" button) |
| **No automatic audio without consent** | "Read page introductions automatically" is **off by default**, persisted only if the user switches it on (tested) |
| Voices detected dynamically | `voiceschanged` listener; list filtered to the active language |
| **No silent wrong-voice reading** | `pickVoice` only returns voices whose language matches; otherwise `VoiceNotice` appears with "Read in <language>" buttons for languages that *do* have a voice **and** a translation of that text (tested, including loading the lazy bundle first) |
| Unavailable voice/dialect | clear message; recorded guidance and cloud TTS are declared as **interfaces only** (`RecordedGuidance`, `CloudTtsProvider`) – none is shipped |
| Long text | split into sentences to avoid browser cut-offs |

Limitations: SpeechSynthesis quality and language coverage depend on the device; many Indian regional languages have no installed voice on common phones.

## Interface

* **Targets:** primary controls ≥ 48 px (`--touch`), large bottom navigation on the seller app, 60 px "large" buttons for main actions.
* **Contrast:** palette tokens chosen for AA on their pairings (forest `#174A36` on ivory/white, white on forest; a darker `--green-600` for green text; status badges use dark text on tinted backgrounds).
* **Not colour alone:** every status badge has an icon **and** text; timelines add text such as "Done / In progress / Upcoming" for screen readers; charts have text titles and tooltips.
* **Keyboard & focus:** visible 3 px focus ring, skip link, modals trap focus and close on Esc, tabs and radio groups use proper roles.
* **Screen readers:** form fields wire `label`/`aria-describedby`/`aria-invalid`; toasts and the voice notice use live regions; tables have captions and are scrollable regions; icons are `aria-hidden` next to text.
* **Motion:** `prefers-reduced-motion` disables animations (CSS + framer-motion).
* **Plain language & minimal typing:** one task per screen, wizard with a progress indicator, numeric inputs use `inputMode`, "use my location" and sample photos reduce typing. Errors are written for non-experts and are translated.
* **Camera & location consent:** both browser permissions are requested only after an explicit button press with a plain explanation; denial, missing camera, in-use camera, insecure context and unsupported browsers each have their own message.
* **Persistent help:** the seller header always shows **Help me** (read page, open help guide, voice settings).

## Not yet done (honest list)

No formal WCAG audit or assistive-technology user testing was run; automated checks cover touch-target height and horizontal overflow only. Colour contrast was designed, not measured with a tool on every state. Charts lack a data-table alternative. Hindi/Gujarati/Marathi strings have not been reviewed by native speakers.
