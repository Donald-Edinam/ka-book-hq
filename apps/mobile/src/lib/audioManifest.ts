import type { AudioSource } from 'expo-audio';
import { BUNDLED_VOICE_SOURCES } from './audioAssets.generated';

export type VoiceLanguage = 'en' | 'tw' | 'ee' | 'gaa';

export type VoiceClipId =
  | 'welcome'
  | 'shop'
  | 'momo'
  | 'customers'
  | 'ready';

export interface VoiceClipMeta {
  id: VoiceClipId;
  caption: Record<VoiceLanguage, string>;
  label: Record<VoiceLanguage, string>;
  source: Record<VoiceLanguage, AudioSource | null>;
}

export const VOICE_CLIPS: Record<VoiceClipId, VoiceClipMeta> = {
  welcome: {
    id: 'welcome',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
      ee: 'GBE MƆFIAFIA · EWE',
      gaa: 'GBEE GBƐTSƆƆMƆ · GA',
    },
    caption: {
      en: "Welcome! Let's set up your book.",
      tw: 'Akwaaba! Ma yɛmmoa wo nhyehyɛ wo sotɔɔ nwoma no mma wo.',
      ee: 'Woezɔ! Na míadzra wò agbalẽa ɖo.',
      gaa: 'Ojekoo! Ha wɔsaa owolo lɛ he.',
    },
    source: BUNDLED_VOICE_SOURCES.welcome,
  },
  shop: {
    id: 'shop',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
      ee: 'GBE MƆFIAFIA · EWE',
      gaa: 'GBEE GBƐTSƆƆMƆ · GA',
    },
    caption: {
      en: 'Type your shop name here. Customers will see it in SMS.',
      tw: 'Mepa wo kyɛw, kyerɛw wo sotɔɔ din wɔ ha. Adetɔfo bɛhu saa din yi wɔ SMS mu.',
      ee: 'Ŋlɔ wò fiase ƒe ŋkɔ ɖe afi sia. Asisiwo akpɔe le SMS me.',
      gaa: 'Ŋmaa oshɔp lɛ gbɛi yɛ biɛ. Jrayelɔi baana yɛ SMS mli.',
    },
    source: BUNDLED_VOICE_SOURCES.shop,
  },
  momo: {
    id: 'momo',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
      ee: 'GBE MƆFIAFIA · EWE',
      gaa: 'GBEE GBƐTSƆƆMƆ · GA',
    },
    caption: {
      en: 'Add the MoMo number your customers should pay into.',
      tw: 'Mepa wo kyɛw, fa MoMo nɔma a adetɔfo bɛtua sika agu mu no to ha.',
      ee: 'Tsɔ MoMo xɛxlẽdzesi si dzi asisiwo axe ga ɖo la de afi sia.',
      gaa: 'Okɛ MoMo nɔmba ni jrayelɔi baawo shika yɛ nɔ lɛ afɔ biɛ.',
    },
    source: BUNDLED_VOICE_SOURCES.momo,
  },
  customers: {
    id: 'customers',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
      ee: 'GBE MƆFIAFIA · EWE',
      gaa: 'GBEE GBƐTSƆƆMƆ · GA',
    },
    caption: {
      en: 'Add a few customers you already give credit to. You can skip this and do it later.',
      tw: 'Fa adetɔfo kakra a wode wɔn ka no ka ho. Sɛ wopɛ a, wobɛtumi atwa ho ayɛ no akyire.',
      ee: 'Tsɔ asisi aɖewo siwo nyi fe le gbɔwò kpe ɖe eŋu. Àte ŋu ato esia ŋu ahawɔe emegbe.',
      gaa: 'Kɛ jrayelɔi fioo ni hiɛ bo nyɔmɔ lɛ afata he. Obaanyɛ oshi enɛ kɛya sɛɛ.',
    },
    source: BUNDLED_VOICE_SOURCES.customers,
  },
  ready: {
    id: 'ready',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
      ee: 'GBE MƆFIAFIA · EWE',
      gaa: 'GBEE GBƐTSƆƆMƆ · GA',
    },
    caption: {
      en: 'Your book is ready. Tap the green button to see who owes you.',
      tw: 'Mo! Wo nwoma no ayɛ krado. Mia bɔten ahabammono no so na hwɛ wɔn a wɔde wo ka.',
      ee: 'Wò agbalẽa sɔ gbe. Te bɔten gbemu la dzi be nàkpɔ ame siwo nyi fe le gbɔwò.',
      gaa: 'Owolo lɛ efee klalo. Mia bɔten krɔŋkrɔŋ lɛ nɔ koni ona mɛi ni hiɛ bo nyɔmɔ.',
    },
    source: BUNDLED_VOICE_SOURCES.ready,
  },
};
