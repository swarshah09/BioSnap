import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initI18n, setAppLanguage } from '@/i18n';
import { pickVoice, speakKey, speakText, useVoice } from './speech';

const v = (lang: string, name = lang, voiceURI = name) => ({ lang, name, voiceURI }) as SpeechSynthesisVoice;

describe('voice selection', () => {
  it('prefers an exact locale match, then any voice for the base language', () => {
    expect(pickVoice([v('en-US'), v('hi-IN')], 'hi-IN')?.lang).toBe('hi-IN');
    expect(pickVoice([v('hi-IN')], 'hi')?.lang).toBe('hi-IN');
    expect(pickVoice([v('en-GB', 'a'), v('en-IN', 'b')], 'en-IN')?.name).toBe('b');
  });
  it('honours the voice the user picked, if it matches the language', () => {
    expect(pickVoice([v('hi-IN', 'A'), v('hi-IN', 'B')], 'hi-IN', 'B')?.name).toBe('B');
  });
  it('returns nothing - never an unrelated voice - when the language has no voice', () => {
    expect(pickVoice([v('en-US'), v('hi-IN')], 'gu-IN')).toBeUndefined();
    expect(pickVoice([], 'hi-IN')).toBeUndefined();
  });
});

describe('unsupported voice fallback', () => {
  const spoken: string[] = [];
  const speak = vi.fn((u: any) => spoken.push(`${u.voice?.lang}:${u.text}`));
  let voices: SpeechSynthesisVoice[] = [];
  beforeAll(async () => {
    await initI18n();
  });
  beforeEach(() => {
    spoken.length = 0;
    speak.mockClear();
    useVoice.setState({ notice: undefined, status: 'idle' });
    (window as any).SpeechSynthesisUtterance = class {
      text: string;
      voice?: any;
      lang = '';
      rate = 1;
      constructor(t: string) {
        this.text = t;
      }
    };
    (window as any).speechSynthesis = {
      speak,
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
      getVoices: () => voices,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    };
  });
  afterEach(() => {
    voices = [];
  });

  it('does not read Gujarati with a Hindi/English voice: it raises a notice instead', async () => {
    voices = [v('en-IN'), v('hi-IN')];
    await setAppLanguage('gu');
    const ok = await speakKey('scan.result.final');
    expect(ok).toBe(false);
    expect(speak).not.toHaveBeenCalled();
    expect(useVoice.getState().notice).toMatchObject({ kind: 'no-voice', lang: 'gu' });
  });

  it("offers a supported fallback language and then speaks that language's own text", async () => {
    voices = [v('en-IN'), v('hi-IN')];
    await setAppLanguage('gu');
    await speakKey('scan.result.final'); // blocked
    const ok = await speakKey('scan.result.final', undefined, 'hi'); // user picked "Read in Hindi"
    expect(ok).toBe(true);
    expect(spoken[0].startsWith('hi-IN:')).toBe(true);
    expect(spoken.join()).toContain('BioSnap');
    expect(spoken.join()).toMatch(/[ऀ-ॿ]/); // Hindi script, not English text read by a Hindi voice
  });

  it('a regional dialect without a voice or translation never uses an unrelated voice', () => {
    voices = [v('en-IN')];
    expect(speakText('नमस्ते', 'mwr')).toBe(false); // falls to Hindi; no Hindi voice installed
    expect(useVoice.getState().notice?.kind).toBe('no-voice');
    expect(speak).not.toHaveBeenCalled();
  });

  it('reports an unsupported browser without throwing', () => {
    delete (window as any).speechSynthesis;
    expect(speakText('hello', 'en')).toBe(false);
    expect(useVoice.getState().notice?.kind).toBe('unsupported');
  });

  it('automatic guidance is off by default (no audio without consent)', () => {
    expect(useVoice.getState().autoGuidance).toBe(false);
  });
});
