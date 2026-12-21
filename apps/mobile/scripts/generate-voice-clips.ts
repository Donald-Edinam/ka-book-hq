/**
 * Generates offline bundled voice guide audio clips for Ka Book onboarding:
 *   - English (`en`): Gemini TTS (`gemini-2.5-flash-preview-tts`) with warm Ghanaian English direction
 *   - Twi (`tw`), Ewe (`ee`), Ga (`gaa`): Khaya AI / GhanaNLP TTS (`https://api.khaya.ai/tts/v1/synthesize`)
 *
 * Usage:
 *   bun --filter @ka-book/mobile generate:voice
 *   bun --filter @ka-book/mobile generate:voice --lang=ee,gaa
 *
 * Optional flags:
 *   --lang=en,tw,ee,gaa   Only generate specific languages (default: all available for provided keys)
 *   --voice=Kore          Gemini prebuilt voice name (default: Kore)
 *   --speaker=female      Khaya AI speaker_id (female | male_low | male_high, default: female)
 *   --fallback-gemini-twi Use Gemini TTS for Twi if KHAYA_API_KEY is not set
 */
import { existsSync, mkdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

type VoiceLanguage = 'en' | 'tw' | 'ee' | 'gaa';
type VoiceClipId = 'welcome' | 'shop' | 'momo' | 'customers' | 'ready';

const KHAYA_LANG_MAP: Record<Exclude<VoiceLanguage, 'en'>, string> = {
  tw: 'twi',
  ee: 'ewe',
  gaa: 'gaa',
};

const CLIPS: Record<VoiceClipId, Record<VoiceLanguage, string>> = {
  welcome: {
    en: "Welcome! Let's set up your book.",
    tw: 'Akwaaba! Ma yɛmmoa wo nhyehyɛ wo sotɔɔ nwoma no mma wo.',
    ee: 'Woezɔ! Na míadzra wò agbalẽa ɖo.',
    gaa: 'Ojekoo! Ha wɔsaa owolo lɛ he.',
  },
  shop: {
    en: 'Type your shop name here. Customers will see it in SMS.',
    tw: 'Mepa wo kyɛw, kyerɛw wo sotɔɔ din wɔ ha. Adetɔfo bɛhu saa din yi wɔ SMS mu.',
    ee: 'Ŋlɔ wò fiase ƒe ŋkɔ ɖe afi sia. Asisiwo akpɔe le SMS me.',
    gaa: 'Ŋmaa oshɔp lɛ gbɛi yɛ biɛ. Jrayelɔi baana yɛ SMS mli.',
  },
  momo: {
    en: 'Add the MoMo number your customers should pay into.',
    tw: 'Mepa wo kyɛw, fa MoMo nɔma a adetɔfo bɛtua sika agu mu no to ha.',
    ee: 'Tsɔ MoMo xɛxlẽdzesi si dzi asisiwo axe ga ɖo la de afi sia.',
    gaa: 'Okɛ MoMo nɔmba ni jrayelɔi baawo shika yɛ nɔ lɛ afɔ biɛ.',
  },
  customers: {
    en: 'Add a few customers you already give credit to. You can skip this and do it later.',
    tw: 'Fa adetɔfo kakra a wode wɔn ka no ka ho. Sɛ wopɛ a, wobɛtumi atwa ho ayɛ no akyire.',
    ee: 'Tsɔ asisi aɖewo siwo nyi fe le gbɔwò kpe ɖe eŋu. Àte ŋu ato esia ŋu ahawɔe emegbe.',
    gaa: 'Kɛ jrayelɔi fioo ni hiɛ bo nyɔmɔ lɛ afata he. Obaanyɛ oshi enɛ kɛya sɛɛ.',
  },
  ready: {
    en: 'Your book is ready. Tap the green button to see who owes you.',
    tw: 'Mo! Wo nwoma no ayɛ krado. Mia bɔten ahabammono no so na hwɛ wɔn a wɔde wo ka.',
    ee: 'Wò agbalẽa sɔ gbe. Te bɔten gbemu la dzi be nàkpɔ ame siwo nyi fe le gbɔwò.',
    gaa: 'Owolo lɛ efee klalo. Mia bɔten krɔŋkrɔŋ lɛ nɔ koni ona mɛi ni hiɛ bo nyɔmɔ.',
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
const langArg = args.find((a) => a.startsWith('--lang='))?.split('=')[1];
const requestedLangs = new Set<VoiceLanguage>(
  langArg
    ? (langArg
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is VoiceLanguage =>
          ['en', 'tw', 'ee', 'gaa'].includes(s),
        ))
    : ['en', 'tw', 'ee', 'gaa'],
);
const clipArg = args.find((a) => a.startsWith('--clips='))?.split('=')[1];
const requestedClips = clipArg
  ? new Set<VoiceClipId>(
      clipArg
        .split(',')
        .map((s) => s.trim())
        .filter((s): s is VoiceClipId =>
          ['welcome', 'shop', 'momo', 'customers', 'ready'].includes(s),
        ),
    )
  : null;
const fallbackGeminiTwi =
  args.includes('--fallback-gemini-twi') || args.includes('--gemini-twi');
const preferGeminiTwi = args.includes('--gemini-twi');

function pcmToWav(pcm: Buffer, sampleRate = 24000, channels = 1): Buffer {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * 2;
  const blockAlign = channels * 2;

  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(16, 34);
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
      : `Speak with a warm, smiling, welcoming Ghanaian voice in natural, everyday Asante Twi (Akan) at a calm, friendly pace: ${text}`;

  const url =
    'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-tts:generateContent';

  let lastErr: Error | null = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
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
      lastErr = new Error(`Gemini TTS failed (${res.status}): ${body}`);
      continue;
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

    const part = json.candidates?.[0]?.content?.parts?.find(
      (p) => p.inlineData?.data,
    )?.inlineData;
    if (!part?.data) {
      lastErr = new Error('Gemini TTS returned no inline audio data.');
      continue;
    }

    const raw = Buffer.from(part.data, 'base64');
    const mime = (part.mimeType || '').toLowerCase();

    if (mime.includes('mpeg') || mime.includes('mp3')) {
      return { ext: 'mp3', data: raw };
    }
    if (mime.includes('wav')) {
      return { ext: 'wav', data: raw };
    }

    const rateMatch = mime.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? Number.parseInt(rateMatch[1], 10) : 24000;
    return { ext: 'wav', data: pcmToWav(raw, sampleRate, 1) };
  }

  throw lastErr ?? new Error('Gemini TTS failed after 3 attempts.');
}

async function synthesizeKhaya(
  text: string,
  lang: Exclude<VoiceLanguage, 'en'>,
): Promise<Buffer> {
  if (!KHAYA_API_KEY) {
    throw new Error('KHAYA_API_KEY is required for Khaya AI TTS.');
  }

  const res = await fetch('https://api.khaya.ai/tts/v1/synthesize', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${KHAYA_API_KEY}`,
    },
    body: JSON.stringify({
      text,
      language: KHAYA_LANG_MAP[lang],
      speaker_id: speakerArg,
      format: 'mp3',
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Khaya AI TTS (${lang}) failed (${res.status}): ${body}`);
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
      `  ${id}: {\n` +
      `    en: ${resolveExpr(id, 'en')},\n` +
      `    tw: ${resolveExpr(id, 'tw')},\n` +
      `    ee: ${resolveExpr(id, 'ee')},\n` +
      `    gaa: ${resolveExpr(id, 'gaa')},\n` +
      '  },',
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
      'Provide GEMINI_API_KEY (for English) and/or KHAYA_API_KEY (for Twi, Ewe, Ga).\n' +
        'Example:\n' +
        '  bun --filter @ka-book/mobile generate:voice --lang=ee,gaa',
    );
    process.exit(1);
  }

  for (const dir of ['en', 'tw', 'ee', 'gaa']) {
    mkdirSync(join(AUDIO_DIR, dir), { recursive: true });
  }

  const clipIds = (Object.keys(CLIPS) as VoiceClipId[]).filter(
    (id) => !requestedClips || requestedClips.has(id),
  );

  for (const id of clipIds) {
    if (requestedLangs.has('en') && GEMINI_API_KEY) {
      console.log(`[EN · Gemini] Generating ${id}...`);
      const { ext, data } = await synthesizeGemini(CLIPS[id].en, 'en');
      const outPath = join(AUDIO_DIR, 'en', `${id}.${ext}`);
      writeFileSync(outPath, data);
      console.log(`  -> saved ${outPath} (${data.length} bytes)`);
    }

    for (const lang of ['tw', 'ee', 'gaa'] as const) {
      if (!requestedLangs.has(lang)) continue;
      if (lang === 'tw' && preferGeminiTwi && GEMINI_API_KEY) {
        console.log(`[TW · Gemini] Generating ${id}...`);
        const { ext, data } = await synthesizeGemini(CLIPS[id].tw, 'tw');
        const oldMp3 = join(AUDIO_DIR, 'tw', `${id}.mp3`);
        if (ext === 'wav' && existsSync(oldMp3)) unlinkSync(oldMp3);
        const outPath = join(AUDIO_DIR, 'tw', `${id}.${ext}`);
        writeFileSync(outPath, data);
        console.log(`  -> saved ${outPath} (${data.length} bytes)`);
      } else if (KHAYA_API_KEY) {
        console.log(
          `[${lang.toUpperCase()} · Khaya AI (${speakerArg})] Generating ${id}...`,
        );
        const data = await synthesizeKhaya(CLIPS[id][lang], lang);
        const oldWav = join(AUDIO_DIR, lang, `${id}.wav`);
        if (existsSync(oldWav)) unlinkSync(oldWav);
        const outPath = join(AUDIO_DIR, lang, `${id}.mp3`);
        writeFileSync(outPath, data);
        console.log(`  -> saved ${outPath} (${data.length} bytes)`);
      } else if (lang === 'tw' && fallbackGeminiTwi && GEMINI_API_KEY) {
        console.log(`[TW · Gemini fallback] Generating ${id}...`);
        const { ext, data } = await synthesizeGemini(CLIPS[id].tw, 'tw');
        const outPath = join(AUDIO_DIR, 'tw', `${id}.${ext}`);
        writeFileSync(outPath, data);
        console.log(`  -> saved ${outPath} (${data.length} bytes)`);
      }
    }
  }

  writeGeneratedManifest();
  console.log(
    '\nDone! Reload Expo (`bunx expo start -c`) to hear the bundled clips.',
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
