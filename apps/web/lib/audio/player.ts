import {
  getVoiceClip,
  type AudioLocale,
  type VoiceClipId,
} from "./manifest";

export type AudioGuideState = "playing" | "paused" | "muted";

const MUTE_STORAGE_KEY = "kabook_voice_guide_muted";

let activeAudio: HTMLAudioElement | null = null;
let activeClipId: VoiceClipId | null = null;
let highlightTimer: number | null = null;
let activeListeners: {
  onStateChange?: (state: AudioGuideState) => void;
  onHighlight?: (fieldId: string | null) => void;
} = {};

export function readVoiceGuideMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function writeVoiceGuideMuted(muted: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_STORAGE_KEY, muted ? "true" : "false");
  } catch {
    // Ignore storage quota / private mode failures
  }
}

function clearHighlightTimer(): void {
  if (highlightTimer !== null && typeof window !== "undefined") {
    window.clearTimeout(highlightTimer);
    highlightTimer = null;
  }
}

export function stopVoiceClip(): void {
  clearHighlightTimer();
  if (activeAudio) {
    activeAudio.pause();
    activeAudio.currentTime = 0;
    activeAudio.src = "";
    activeAudio = null;
  }
  activeClipId = null;
  activeListeners.onHighlight?.(null);
  activeListeners.onStateChange?.(readVoiceGuideMuted() ? "muted" : "paused");
  activeListeners = {};
}

export function pauseVoiceClip(): void {
  clearHighlightTimer();
  if (activeAudio && !activeAudio.paused) {
    activeAudio.pause();
  }
  activeListeners.onStateChange?.(readVoiceGuideMuted() ? "muted" : "paused");
}

function pickPreferredSrc(
  audio: HTMLAudioElement,
  opusSrc: string,
  mp3Src: string,
): string {
  const canOpus =
    audio.canPlayType("audio/ogg; codecs=opus") ||
    audio.canPlayType("audio/webm; codecs=opus");
  return canOpus ? opusSrc : mp3Src;
}

export async function playVoiceClip(
  clipId: VoiceClipId,
  locale: AudioLocale = "en",
  options?: {
    fromStart?: boolean;
    onStateChange?: (state: AudioGuideState) => void;
    onHighlight?: (fieldId: string | null) => void;
  },
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (readVoiceGuideMuted()) {
    options?.onStateChange?.("muted");
    return false;
  }

  const clip = getVoiceClip(clipId, locale);

  // Resume existing paused clip if same clip and not replaying from start
  if (
    activeAudio &&
    activeClipId === clipId &&
    !options?.fromStart &&
    activeAudio.paused &&
    activeAudio.currentTime > 0
  ) {
    activeListeners = {
      onStateChange: options?.onStateChange,
      onHighlight: options?.onHighlight,
    };
    try {
      await activeAudio.play();
      activeListeners.onStateChange?.("playing");
      return true;
    } catch {
      activeListeners.onStateChange?.("paused");
      return false;
    }
  }

  stopVoiceClip();

  const audio = new Audio();
  audio.preload = "auto";
  const primarySrc = pickPreferredSrc(
    audio,
    clip.source.opusSrc,
    clip.source.mp3Src,
  );
  audio.src = primarySrc;

  activeAudio = audio;
  activeClipId = clipId;
  activeListeners = {
    onStateChange: options?.onStateChange,
    onHighlight: options?.onHighlight,
  };

  let triedFallback = primarySrc === clip.source.mp3Src;

  audio.addEventListener("ended", () => {
    clearHighlightTimer();
    activeListeners.onHighlight?.(null);
    activeListeners.onStateChange?.("paused");
  });

  audio.addEventListener("error", () => {
    if (!triedFallback && activeAudio === audio) {
      triedFallback = true;
      audio.src = clip.source.mp3Src;
      void audio.play().catch(() => {
        clearHighlightTimer();
        activeListeners.onHighlight?.(null);
        activeListeners.onStateChange?.("paused");
      });
      return;
    }
    clearHighlightTimer();
    activeListeners.onHighlight?.(null);
    activeListeners.onStateChange?.("paused");
  });

  try {
    await audio.play();
    activeListeners.onStateChange?.("playing");
    highlightTimer = window.setTimeout(() => {
      if (activeAudio === audio && !audio.paused) {
        activeListeners.onHighlight?.(clip.highlightFieldId);
      }
    }, clip.highlightAtMs);
    return true;
  } catch {
    // Missing clip or browser autoplay restriction — keep captions visible without crashing
    clearHighlightTimer();
    activeListeners.onHighlight?.(null);
    activeListeners.onStateChange?.("paused");
    return false;
  }
}
