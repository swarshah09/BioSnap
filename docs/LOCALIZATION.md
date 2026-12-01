# Localization

Internationalization is architecture, not an add-on: **Country → State/Province → languages**, with the *chosen* language independent of location.

## Pieces

| Piece | Where |
|---|---|
| Locale registry (30 languages, 10 countries, 16 Indian states) | `packages/shared/src/locales.ts` |
| i18next setup, lazy bundles, fallback chains, fonts, RTL | `apps/web/src/i18n/index.ts` |
| Translation files | `apps/web/src/i18n/locales/<code>/{common,seller,scan,public,consumer,broker}.json` |
| Locale-aware numbers / currency / dates / weights | `apps/web/src/lib/format.ts` (`Intl.*`, INR + kg/quintal/tonne by default for India) |
| Language + country + state picker with honest status | `components/LanguageDialog.tsx` |
| Coverage computation and report | `i18n/coverage.ts`, `/about` page, `scripts/gen-docs.py` |
| Optional dynamic-content translation interface | `POST /api/v1/localization/translate` (provider interface + cache + fallback; **no provider is bundled**, so it reports `available:false` and the client keeps the original text) |

## Honest status model

| Status | Meaning |
|---|---|
| **Translated** | full core-workflow strings written (English, Hindi, Gujarati, Marathi). *Native-speaker review is still recommended.* |
| **Machine-translated** | only a small essentials set (navigation, scan sentence, pickup steps…) machine-translated, *awaiting native review*; everything else shows English |
| **Not yet available** | no strings; the UI renders the declared fallback (e.g. Marwari → Hindi, Konkani → Marathi, Kashmiri → Urdu) and the picker says so |

Nothing claims "every language in the world"; the registry simply makes adding one a data task.

### Coverage (generated from the real files)

"Core workflow" = what a farmer needs end to end: navigation, scanner, wizard, pickups, earnings, payments, help, voice, language picker, statuses, errors, landing hero, sign-in. "All screens" also includes the buyer marketplace and the broker command centre, which are English-only for now.

| Language | Code | Status | Core workflow | All screens | Falls back to |
|---|---|---|---|---|---|
| English | `en` | Translated – native review pending | 100% (559/559) | 100% (1145/1145) | English |
| Hindi | `hi` | Translated – native review pending | 100% (559/559) | 49% (559/1145) | English |
| Gujarati | `gu` | Translated – native review pending | 100% (559/559) | 49% (559/1145) | English |
| Marathi | `mr` | Translated – native review pending | 100% (559/559) | 49% (559/1145) | English |
| Punjabi | `pa` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Bengali | `bn` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Tamil | `ta` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Telugu | `te` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Kannada | `kn` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Malayalam | `ml` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Odia | `or` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Assamese | `as` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Urdu | `ur` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Nepali | `ne` | Machine-translated – awaiting native review | 11% (63/559) | 6% (63/1145) | English |
| Sanskrit | `sa` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Konkani | `kok` | Not yet available | 0% (0/559) | 0% (0/1145) | mr |
| Sindhi | `sd` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Kashmiri | `ks` | Not yet available | 0% (0/559) | 0% (0/1145) | ur |
| Dogri | `doi` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Maithili | `mai` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Bodo | `brx` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Manipuri (Meitei) | `mni` | Not yet available | 0% (0/559) | 0% (0/1145) | English |
| Santali | `sat` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Marwari | `mwr` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Mewari | `mtr` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Wagdi | `bgq` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Dhundhari | `dhd` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Harauti | `hoj` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Mewati | `wtm` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |
| Shekhawati | `shk` | Not yet available | 0% (0/559) | 0% (0/1145) | hi |

Automated tests enforce: every `t("key")` used in code exists in English; Hindi/Gujarati/Marathi core coverage is exactly 100 %; placeholders (`{{x}}`) survive in every language; no language file invents keys; registry status matches reality.

## Behaviour

* **Lazy loading** – each language/feature file is a separate chunk, loaded when needed (`import.meta.glob`).
* **Fallback chain** – selected language → its registry fallback → English, per key. Speech uses the language the text *actually came from* (`resolveKeyLanguage`).
* **Persistence & detection** – stored preference first, then the browser's languages; a signed-in user's language is saved on the server.
* **Fonts** – only the Noto family for the active script is requested (`Noto Sans Devanagari`, `Gujarati`, `Gurmukhi`, …), plus Manrope for Latin.
* **RTL** – Urdu, Sindhi and Kashmiri set `dir="rtl"`; layouts use logical CSS properties (`inline-start/end`).
* **Numbers/dates** – `Intl` with `<language>-<country>` when supported (e.g. `hi-IN`), else the bare language, else `en-IN`.
* **Units** – country metadata lists preferred weight units (India: kg, quintal, tonne; US: lb, short ton – formatter currently renders kg/quintal/tonne).

## Adding a language or dialect

1. Add/adjust the entry in `locales.ts` (code, native name, script, BCP-47 speech tag, status, fallback).
2. Create `locales/<code>/` files; translate `common.json` first. Keep `{{placeholders}}`. `scripts/apply_translation.py` can apply index-aligned translations and validates placeholders.
3. Set status to `machine` or `translated` only when the files back it up (the test suite fails otherwise).
4. Run `npm test -w apps/web` and `python3 scripts/gen-docs.py`.
5. Rajasthan dialects (Marwari, Mewari, Wagdi, Dhundhari, Harauti, Mewati, Shekhawati) are registered and appear for Rajasthan, but are **not yet translated**; they fall back to Hindi with a visible note.

## Voice and language

Browser voices exist for far fewer languages than the UI covers. See [ACCESSIBILITY](ACCESSIBILITY.md): the app never reads a language with an unrelated voice; it offers supported alternatives instead.
