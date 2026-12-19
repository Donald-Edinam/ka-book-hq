export type VoiceLanguage = 'en' | 'tw';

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
}

export const VOICE_CLIPS: Record<VoiceClipId, VoiceClipMeta> = {
  welcome: {
    id: 'welcome',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
    },
    caption: {
      en: "Welcome! Let's set up your book.",
      tw: 'Akwaaba! Ma yɛnhyehyɛ wo nwoma no.',
    },
  },
  shop: {
    id: 'shop',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
    },
    caption: {
      en: 'Type your shop name here. Customers will see it in SMS.',
      tw: 'Kyerɛw wo sotɔɔ din wɔ ha. Adetɔfo bɛhu wɔ SMS mu.',
    },
  },
  momo: {
    id: 'momo',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
    },
    caption: {
      en: 'Add the MoMo number your customers should pay into.',
      tw: 'Fa MoMo nɔma a adetɔfo bɛtua sika agu mu no to ha.',
    },
  },
  customers: {
    id: 'customers',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
    },
    caption: {
      en: 'Add a few customers you already give credit to. You can skip this and do it later.',
      tw: 'Fa adetɔfo kakra a wode wɔn ka no ka ho. Wobɛtumi atwa ho ayɛ no akyire.',
    },
  },
  ready: {
    id: 'ready',
    label: {
      en: 'VOICE GUIDE · ENGLISH',
      tw: 'NNE AKWANKYERƐ · TWI',
    },
    caption: {
      en: 'Your book is ready. Tap the green button to see who owes you.',
      tw: 'Wo nwoma no ayɛ krado. Mia bɔten ahabammono no so na hwɛ wɔn a wɔde wo ka.',
    },
  },
};
