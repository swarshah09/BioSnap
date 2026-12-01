// Locale registry: Country -> State/Province -> languages (independent of the language the user picks).
// "status" is an honest translation-coverage label, never a claim of native review.
//   translated  - complete core workflow strings written; native review still recommended
//   machine     - core strings machine-translated; awaiting native-language review
//   unavailable - no translation yet; the UI falls back (see `fallback`) and tells the user so

export type TranslationStatus = 'translated' | 'machine' | 'unavailable';

export interface LanguageInfo {
  code: string;
  name: string;
  nativeName: string;
  script: string;
  rtl?: boolean;
  /** BCP-47 tag used to look up a browser SpeechSynthesis voice. */
  speechTag: string;
  status: TranslationStatus;
  /** Language shown (and spoken, only with consent) when `status` is unavailable. */
  fallback?: string;
  group: 'base' | 'scheduled' | 'rajasthan';
}

const L = (
  code: string,
  name: string,
  nativeName: string,
  script: string,
  speechTag: string,
  status: TranslationStatus,
  group: LanguageInfo['group'] = 'scheduled',
  extra: Partial<LanguageInfo> = {},
): LanguageInfo => ({ code, name, nativeName, script, speechTag, status, group, ...extra });

export const LANGUAGES: LanguageInfo[] = [
  L('en', 'English', 'English', 'Latin', 'en-IN', 'translated', 'base'),
  L('hi', 'Hindi', 'हिन्दी', 'Devanagari', 'hi-IN', 'translated'),
  L('gu', 'Gujarati', 'ગુજરાતી', 'Gujarati', 'gu-IN', 'translated'),
  L('mr', 'Marathi', 'मराठी', 'Devanagari', 'mr-IN', 'translated'),
  L('pa', 'Punjabi', 'ਪੰਜਾਬੀ', 'Gurmukhi', 'pa-IN', 'machine'),
  L('bn', 'Bengali', 'বাংলা', 'Bengali', 'bn-IN', 'machine'),
  L('ta', 'Tamil', 'தமிழ்', 'Tamil', 'ta-IN', 'machine'),
  L('te', 'Telugu', 'తెలుగు', 'Telugu', 'te-IN', 'machine'),
  L('kn', 'Kannada', 'ಕನ್ನಡ', 'Kannada', 'kn-IN', 'machine'),
  L('ml', 'Malayalam', 'മലയാളം', 'Malayalam', 'ml-IN', 'machine'),
  L('or', 'Odia', 'ଓଡ଼ିଆ', 'Odia', 'or-IN', 'machine'),
  L('as', 'Assamese', 'অসমীয়া', 'Bengali', 'as-IN', 'machine'),
  L('ur', 'Urdu', 'اردو', 'Arabic', 'ur-IN', 'machine', 'scheduled', { rtl: true }),
  L('ne', 'Nepali', 'नेपाली', 'Devanagari', 'ne-NP', 'machine'),
  L('sa', 'Sanskrit', 'संस्कृतम्', 'Devanagari', 'sa-IN', 'unavailable', 'scheduled', { fallback: 'hi' }),
  L('kok', 'Konkani', 'कोंकणी', 'Devanagari', 'kok-IN', 'unavailable', 'scheduled', { fallback: 'mr' }),
  L('sd', 'Sindhi', 'سنڌي', 'Arabic', 'sd-IN', 'unavailable', 'scheduled', { fallback: 'hi', rtl: true }),
  L('ks', 'Kashmiri', 'كٲشُر', 'Arabic', 'ks-IN', 'unavailable', 'scheduled', { fallback: 'ur', rtl: true }),
  L('doi', 'Dogri', 'डोगरी', 'Devanagari', 'doi-IN', 'unavailable', 'scheduled', { fallback: 'hi' }),
  L('mai', 'Maithili', 'मैथिली', 'Devanagari', 'mai-IN', 'unavailable', 'scheduled', { fallback: 'hi' }),
  L('brx', 'Bodo', 'बर’', 'Devanagari', 'brx-IN', 'unavailable', 'scheduled', { fallback: 'hi' }),
  L('mni', 'Manipuri (Meitei)', 'মৈতৈলোন্', 'Bengali', 'mni-IN', 'unavailable', 'scheduled', {
    fallback: 'bn',
  }),
  L('sat', 'Santali', 'ᱥᱟᱱᱛᱟᱲᱤ', 'Ol Chiki', 'sat-IN', 'unavailable', 'scheduled', { fallback: 'hi' }),
  // Rajasthan regional languages / dialects. No complete translation exists yet; they fall back to Hindi.
  L('mwr', 'Marwari', 'मारवाड़ी', 'Devanagari', 'mwr-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
  L('mtr', 'Mewari', 'मेवाड़ी', 'Devanagari', 'mtr-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
  L('bgq', 'Wagdi', 'वागड़ी', 'Devanagari', 'bgq-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
  L('dhd', 'Dhundhari', 'ढूंढाड़ी', 'Devanagari', 'dhd-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
  L('hoj', 'Harauti', 'हाड़ौती', 'Devanagari', 'hoj-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
  L('wtm', 'Mewati', 'मेवाती', 'Devanagari', 'wtm-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
  L('shk', 'Shekhawati', 'शेखावाटी', 'Devanagari', 'shk-IN', 'unavailable', 'rajasthan', { fallback: 'hi' }),
];

export const LANGUAGE_MAP: Record<string, LanguageInfo> = Object.fromEntries(
  LANGUAGES.map((l) => [l.code, l]),
);

export interface StateInfo {
  code: string;
  name: string;
  languages: string[];
}
export interface CountryInfo {
  code: string; // ISO 3166-1 alpha-2
  name: string;
  currency: string; // ISO 4217
  locale: string; // default Intl locale
  /** Weight units shown to users, in order of preference. */
  units: ('kg' | 'quintal' | 'tonne' | 'lb' | 'short_ton')[];
  languages: string[];
  states: StateInfo[];
}

export const COUNTRIES: CountryInfo[] = [
  {
    code: 'IN',
    name: 'India',
    currency: 'INR',
    locale: 'en-IN',
    units: ['kg', 'quintal', 'tonne'],
    languages: ['hi', 'en'],
    states: [
      {
        code: 'RJ',
        name: 'Rajasthan',
        languages: ['hi', 'mwr', 'mtr', 'bgq', 'dhd', 'hoj', 'wtm', 'shk', 'en'],
      },
      { code: 'GJ', name: 'Gujarat', languages: ['gu', 'hi', 'sd', 'en'] },
      { code: 'MH', name: 'Maharashtra', languages: ['mr', 'kok', 'hi', 'en'] },
      { code: 'PB', name: 'Punjab', languages: ['pa', 'hi', 'en'] },
      { code: 'HR', name: 'Haryana', languages: ['hi', 'pa', 'wtm', 'en'] },
      { code: 'UP', name: 'Uttar Pradesh', languages: ['hi', 'ur', 'en'] },
      { code: 'MP', name: 'Madhya Pradesh', languages: ['hi', 'mr', 'en'] },
      { code: 'WB', name: 'West Bengal', languages: ['bn', 'ne', 'sat', 'en'] },
      { code: 'TN', name: 'Tamil Nadu', languages: ['ta', 'en'] },
      { code: 'TG', name: 'Telangana', languages: ['te', 'ur', 'en'] },
      { code: 'KA', name: 'Karnataka', languages: ['kn', 'en'] },
      { code: 'KL', name: 'Kerala', languages: ['ml', 'en'] },
      { code: 'OD', name: 'Odisha', languages: ['or', 'en'] },
      { code: 'AS', name: 'Assam', languages: ['as', 'brx', 'en'] },
      { code: 'BR', name: 'Bihar', languages: ['hi', 'mai', 'en'] },
      { code: 'JK', name: 'Jammu & Kashmir', languages: ['ks', 'doi', 'ur', 'en'] },
    ],
  },
  {
    code: 'NP',
    name: 'Nepal',
    currency: 'NPR',
    locale: 'ne-NP',
    units: ['kg', 'tonne'],
    languages: ['ne', 'en'],
    states: [],
  },
  {
    code: 'BD',
    name: 'Bangladesh',
    currency: 'BDT',
    locale: 'bn-BD',
    units: ['kg', 'tonne'],
    languages: ['bn', 'en'],
    states: [],
  },
  {
    code: 'LK',
    name: 'Sri Lanka',
    currency: 'LKR',
    locale: 'en-LK',
    units: ['kg', 'tonne'],
    languages: ['en', 'ta'],
    states: [],
  },
  {
    code: 'PK',
    name: 'Pakistan',
    currency: 'PKR',
    locale: 'ur-PK',
    units: ['kg', 'tonne'],
    languages: ['ur', 'pa', 'sd', 'en'],
    states: [],
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    currency: 'AED',
    locale: 'en-AE',
    units: ['kg', 'tonne'],
    languages: ['en', 'ur', 'hi'],
    states: [],
  },
  {
    code: 'US',
    name: 'United States',
    currency: 'USD',
    locale: 'en-US',
    units: ['lb', 'short_ton'],
    languages: ['en'],
    states: [],
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    currency: 'GBP',
    locale: 'en-GB',
    units: ['kg', 'tonne'],
    languages: ['en'],
    states: [],
  },
  {
    code: 'CA',
    name: 'Canada',
    currency: 'CAD',
    locale: 'en-CA',
    units: ['kg', 'tonne'],
    languages: ['en'],
    states: [],
  },
  {
    code: 'AU',
    name: 'Australia',
    currency: 'AUD',
    locale: 'en-AU',
    units: ['kg', 'tonne'],
    languages: ['en'],
    states: [],
  },
];

export const COUNTRY_MAP: Record<string, CountryInfo> = Object.fromEntries(COUNTRIES.map((c) => [c.code, c]));

/** Language to actually render for `code`, following the registry fallback. */
export function resolveRenderLanguage(code: string): { render: string; fellBack: boolean } {
  const info = LANGUAGE_MAP[code];
  if (!info) return { render: 'en', fellBack: code !== 'en' };
  if (info.status === 'unavailable') return { render: info.fallback ?? 'en', fellBack: true };
  return { render: code, fellBack: false };
}
