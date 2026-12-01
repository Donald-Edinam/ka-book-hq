import {
  AUDIO_CLIP_MANIFEST,
  type AudioLocale,
  type VoiceClipId,
} from "./manifest";

let activeAudio: HTMLAudioElement | null = null;

export function stopVoiceClip(): void {
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio = null;
  }
}

export async function playVoiceClip(
  clipId: VoiceClipId,
  locale: AudioLocale = "en",
): Promise<void> {
  if (typeof window === "undefined") return;
  stopVoiceClip();
  const src = AUDIO_CLIP_MANIFEST[locale][clipId];
  activeAudio = new Audio(src);
  await activeAudio.play();
}
