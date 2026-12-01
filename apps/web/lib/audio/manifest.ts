export type AudioLocale = "en" | "tw";

export type VoiceClipId =
  | "welcome"
  | "record-credit"
  | "record-payment"
  | "sync-complete";

export const AUDIO_CLIP_MANIFEST: Record<
  AudioLocale,
  Record<VoiceClipId, string>
> = {
  en: {
    welcome: "/audio/en/welcome.mp3",
    "record-credit": "/audio/en/record-credit.mp3",
    "record-payment": "/audio/en/record-payment.mp3",
    "sync-complete": "/audio/en/sync-complete.mp3",
  },
  tw: {
    welcome: "/audio/tw/welcome.mp3",
    "record-credit": "/audio/tw/record-credit.mp3",
    "record-payment": "/audio/tw/record-payment.mp3",
    "sync-complete": "/audio/tw/sync-complete.mp3",
  },
};
