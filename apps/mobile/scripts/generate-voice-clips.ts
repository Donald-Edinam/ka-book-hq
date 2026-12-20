/**
 * Generates offline bundled voice guide audio clips for Ka Book onboarding:
 *   - English (`en`): Gemini TTS (`gemini-2.5-flash-preview-tts`) with warm Ghanaian English direction
 *   - Twi (`tw`): Khaya AI / GhanaNLP TTS (`https://api.khaya.ai/tts/v1/synthesize`)
 *
 * Usage:
 *   GEMINI_API_KEY=... KHAYA_API_KEY=... bun --filter @ka-book/mobile generate:voice
 *
 * Optional flags:
 *   --voice=Kore          Gemini prebuilt voice name (default: Kore)
 *   --speaker=female      Khaya AI speaker_id (female | male_low | male_high, default: female)
 *   --fallback-gemini-twi Use Gemini TTS for Twi if KHAYA_API_KEY is not set
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

type VoiceLanguage = 'en' | 'tw';
type VoiceClipId = 'welcome' | 'shop' | 'momo' | 'customers' | 'ready';

const CLIPS: Record<VoiceClipId, Record<VoiceLanguage, string>> = {
  welcome: {
    en: "Welcome! Let's set up your book.",
    tw: 'Akwaaba! Ma yɛnhyehyɛ wo nwoma no.',
  },
  shop: {
    en: 'Type your shop name here. Customers will see it in SMS.',
    tw: 'Kyerɛw wo sotɔɔ din wɔ ha. Adetɔfo bɛhu wɔ SMS mu.',
  },
  momo: {
    en: 'Add the MoMo number your customers should pay into.',
    tw: 'Fa MoMo nɔma a adetɔfo bɛtua sika agu mu no to ha.',
  },
  customers: {
    en: 'Add a few customers you already give credit to. You can skip this and do it later.',
    tw: 'Fa adetɔfo kakra a wode wɔn ka no ka ho. Wobɛtumi atwa ho ayɛ no akyire.',
  },
  ready: {
    en: 'Your book is ready. Tap the green button to see who owes you.',
    tw: 'Wo nwoma no ayɛ krado. Mia bɔten ahabammono no so na hwɛ wɔn a wɔde wo ka.',
  },
};

const ROOT = resolve(import.meta.dir, '..');
const AUDIO_DIR = join(ROOT, 'assets', 'audio');
const MANIFEST_OUT = join(ROOT, 'src', 'lib', 'audioAssets.generated.ts');

const GEMINI_API_KEY = process.env.GEMINI_API_KEY?.trim();
const KHAYA_API_KEY = process.env.KHAYA_API_KEY?.trim();

const args = process.argv.slice(2);
const voiceArg =
  args.find((a) => a.startsWith('--voice='))?.split('=')[1] || 'Kore';
const speakerArg =
  args.find((a) => a.startsWith('--speaker='))?.split('=')[1] || 'female';
const fallbackGeminiTwi = args.includes('--fallback-gemini-twi');

/**
 * Wraps raw 16-bit mono PCM (24kHz) returned by Gemini TTS in a standard 44-byte WAV header.
 */
function pcmToWav(pcm: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // AudioFormat = PCM
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34); // BitsPerSample
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);

  return Buffer.concat([header, pcm]);
}

async function synthesizeGemini(
  text: string,
  lang: VoiceLanguage,
): Promise<{ ext: 'wav' | 'mp3'; data: Buffer }> {
  if (!GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is required for Gemini TTS.');
  }

  const direction =
    lang === 'en'
      ? `Speak warmly, clearly, and at a calm pace in a friendly Ghanaian English accent: ${text}`
      : `Speak warmly and clearly in natural Asante Twi (Akan): ${text}`;

  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': GEMINI_API_KEY,
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: direction }] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voiceArg },
          },
        },
      },
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Gemini TTS failed (${res.status}): ${body}`);
  }

  const json = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  };

  const part = json.candidates?.[0]?.content?.parts?.[0]?.inlineData;
  if (!part?.data) {
    throw new Error('Gemini TTS returned no inline audio data.');
  }

  const raw = Buffer.from(part.data, 'base64');
  const mime = (part.mimeType || '').toLowerCase();

  if (mime.includes('mpeg') || mime.includes('mp3')) {
    return { ext: 'mp3', data: raw };
  }
  if (mime.includes('wav')) {
    return { ext: 'wav', data: raw };
  }

  // Gemini TTS defaults to audio/L16;codec=pcm;rate=24000
  const rateMatch = mime.match(/rate=(\d+)/);
  const sampleRate = rateMatch ? Number.parseInt(rateMatch[1], 10) : 24000;
  return { ext: 'wav', data: pcmToWav(raw, sampleRate, 1) };
}

async function synthesizeKhayaTwi(text: string): Promise<Buffer> {
  if (!KHAYA_API_KEY) {
    throw new Error('KHAYA_API_KEY is required for Khaya AI Twi TTS.');
  }

  const res = await fetch('https://api.khaya.ai/tts/v1/synthesize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${KHAYA_API_KEY}`,
    },
    body: JSON.stringify({
      text,
      language: 'twi',
      speaker_id: speakerArg,
      format: 'mp3',
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Khaya AI TTS failed (${res.status}): ${body}`);
  }

  return Buffer.from(await res.arrayBuffer());
}

function writeGeneratedManifest() {
  const clipIds: VoiceClipId[] = [
    'welcome',
    'shop',
    'momo',
    'customers',
    'ready',
  ];

  const resolveExpr = (id: VoiceClipId, lang: VoiceLanguage): string => {
    for (const ext of ['mp3', 'wav'] as const) {
      const candidate = join(AUDIO_DIR, lang, `${id}.${ext}`);
      if (existsSync(candidate)) {
        return `require('../../assets/audio/${lang}/${id}.${ext}')`;
      }
    }
    return 'null';
  };

  const lines = clipIds.map(
    (id) =>
      `  ${id}: { en: ${resolveExpr(id, 'en')}, tw: ${resolveExpr(id, 'tw')} },`,
  );

  const content = `import type { AudioSource } from 'expo-audio';
import type { VoiceClipId, VoiceLanguage } from './audioManifest';

/**
 * Auto-generated by \`bun --filter @ka-book/mobile generate:voice\`.
 * Any \`null\` slot falls back to on-device \`expo-speech\`.
 */
export const BUNDLED_VOICE_SOURCES: Record<
  VoiceClipId,
  Record<VoiceLanguage, AudioSource | null>
> = {
${lines.join('\n')}
};
`;

  writeFileSync(MANIFEST_OUT, content, 'utf8');
  console.log(`\nUpdated ${MANIFEST_OUT}`);
}

async function main() {
  if (!GEMINI_API_KEY && !KHAYA_API_KEY) {
    console.error(
      'Provide GEMINI_API_KEY (for English) and/or KHAYA_API_KEY (for Twi).\n' +
        'Example:\n' +
        '  GEMINI_API_KEY=... KHAYA_API_KEY=... bun --filter @ka-book/mobile generate:voice',
    );
    process.exit(1);
  }

  mkdirSync(join(AUDIO_DIR, 'en'), { recursive: true });
  mkdirSync(join(AUDIO_DIR, 'tw'), { recursive: true });

  const clipIds = Object.keys(CLIPS) as VoiceClipId[];

  for (const id of clipIds) {
    if (GEMINI_API_KEY) {
      console.log(`[EN · Gemini] Generating ${id}...`);
      const { ext, data } = await synthesizeGemini(CLIPS[id].en, 'en');
      const outPath = join(AUDIO_DIR, 'en', `${id}.${ext}`);
      writeFileSync(outPath, data);
      console.log(`  -> saved ${outPath} (${data.length} bytes)`);
    }

    if (KHAYA_API_KEY) {
      console.log(`[TW · Khaya AI] Generating ${id}...`);
      const data = await synthesizeKhayaTwi(CLIPS[id].tw);
      const outPath = join(AUDIO_DIR, 'tw', `${id}.mp3`);
      writeFileSync(outPath, data);
      console.log(`  -> saved ${outPath} (${data.length} bytes)`);
    } else if (fallbackGeminiTwi && GEMINI_API_KEY) {
      console.log(`[TW · Gemini fallback] Generating ${id}...`);
      const { ext, data } = await synthesizeGemini(CLIPS[id].tw, 'tw');
      const outPath = join(AUDIO_DIR, 'tw', `${id}.${ext}`);
      writeFileSync(outPath, data);
      console.log(`  -> saved ${outPath} (${data.length} bytes)`);
    }
  }

  writeGeneratedManifest();
  console.log('\nDone! Reload Expo (`bunx expo start -c`) to hear the bundled clips.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
