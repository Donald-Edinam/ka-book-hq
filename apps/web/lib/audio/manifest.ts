import type { Language } from "@ka-book/shared";

export type AudioLocale = Language;

export type VoiceClipId =
  | "welcome"
  | "shop"
  | "momo"
  | "customers"
  | "ready";

export interface ClipSource {
  caption: string;
  opusSrc: string;
  mp3Src: string;
}

export interface VoiceClipDefinition {
  id: VoiceClipId;
  /** Target form field ID to highlight with the gold focus ring at highlightAtMs. */
  highlightFieldId: string;
  /** Cue time in milliseconds into the clip when the target field highlights. */
  highlightAtMs: number;
  locales: Record<AudioLocale, ClipSource>;
}

export const VOICE_CLIPS: Record<VoiceClipId, VoiceClipDefinition> = {
  welcome: {
    id: "welcome",
    highlightFieldId: "language-picker",
    highlightAtMs: 1200,
    locales: {
      en: {
        caption:
          "Welcome to Ka Book. Choose English or Twi, then tap Continue to set up your credit book.",
        opusSrc: "/audio/en/welcome.opus",
        mp3Src: "/audio/en/welcome.mp3",
      },
      tw: {
        caption:
          "Akwaaba ba Ka Book. Paw Borɔfo anaa Twi, na mia Toa so sɛ wobɛhyɛ wo ka nwoma ase.",
        opusSrc: "/audio/tw/welcome.opus",
        mp3Src: "/audio/tw/welcome.mp3",
      },
    },
  },
  shop: {
    id: "shop",
    highlightFieldId: "shop-name",
    highlightAtMs: 1400,
    locales: {
      en: {
        caption:
          "Enter your shop name and area so customers recognize your messages and receipts.",
        opusSrc: "/audio/en/shop.opus",
        mp3Src: "/audio/en/shop.mp3",
      },
      tw: {
        caption:
          "Twerɛ wo sotɔɔ din ne beaeɛ a ɛwɔ sɛnea wo adetɔfoɔ bɛhu wo nkrataa.",
        opusSrc: "/audio/tw/shop.opus",
        mp3Src: "/audio/tw/shop.mp3",
      },
    },
  },
  momo: {
    id: "momo",
    highlightFieldId: "momo-number",
    highlightAtMs: 1500,
    locales: {
      en: {
        caption:
          "Add the Mobile Money number where you receive payments, and check the account name.",
        opusSrc: "/audio/en/momo.opus",
        mp3Src: "/audio/en/momo.mp3",
      },
      tw: {
        caption:
          "Fa wo Mobile Money nɔma a wogye sika wɔ so no to hɔ, na hwɛ sɛ din no yɛ pɛ.",
        opusSrc: "/audio/tw/momo.opus",
        mp3Src: "/audio/tw/momo.mp3",
      },
    },
  },
  customers: {
    id: "customers",
    highlightFieldId: "customer-import",
    highlightAtMs: 1200,
    locales: {
      en: {
        caption:
          "Add your first customers now or import them from your phone contacts.",
        opusSrc: "/audio/en/customers.opus",
        mp3Src: "/audio/en/customers.mp3",
      },
      tw: {
        caption:
          "Fa wo adetɔfoɔ a wɔdi kan no ka ho seesei anaa yi wɔn fi wo fon nɔma mu.",
        opusSrc: "/audio/tw/customers.opus",
        mp3Src: "/audio/tw/customers.mp3",
      },
    },
  },
  ready: {
    id: "ready",
    highlightFieldId: "go-home",
    highlightAtMs: 1000,
    locales: {
      en: {
        caption:
          "Your book is ready. Tap Go to my book to record credit and cash payments anytime, even offline.",
        opusSrc: "/audio/en/ready.opus",
        mp3Src: "/audio/en/ready.mp3",
      },
      tw: {
        caption:
          "Wo nwoma no ayɛ krado. Mia Kɔ me nwoma so na twerɛ ka ne sika tua bere biara.",
        opusSrc: "/audio/tw/ready.opus",
        mp3Src: "/audio/tw/ready.mp3",
      },
    },
  },
};

export function getVoiceClip(
  clipId: VoiceClipId,
  locale: AudioLocale = "en",
): VoiceClipDefinition & { source: ClipSource } {
  const def = VOICE_CLIPS[clipId];
  return {
    ...def,
    source: def.locales[locale] ?? def.locales.en,
  };
}
