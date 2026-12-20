import type { VoiceLanguage } from './audioManifest';

interface VoicePrefs {
  language: VoiceLanguage;
  muted: boolean;
}

let prefs: VoicePrefs = {
  language: 'en',
  muted: false,
};

const listeners = new Set<(next: VoicePrefs) => void>();

export function getOnboardingVoicePrefs(): VoicePrefs {
  return prefs;
}

export function setOnboardingVoicePrefs(partial: Partial<VoicePrefs>): void {
  prefs = { ...prefs, ...partial };
  for (const fn of listeners) {
    fn(prefs);
  }
}

export function subscribeOnboardingVoicePrefs(
  fn: (next: VoicePrefs) => void,
): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
