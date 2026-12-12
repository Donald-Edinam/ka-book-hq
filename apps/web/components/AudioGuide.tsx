"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getVoiceClip,
  type AudioLocale,
  type VoiceClipId,
} from "../lib/audio/manifest";
import {
  pauseVoiceClip,
  playVoiceClip,
  readVoiceGuideMuted,
  stopVoiceClip,
  writeVoiceGuideMuted,
  type AudioGuideState,
} from "../lib/audio/player";
import { Button } from "./Button";
import { Icon } from "./Icon";

export interface AudioGuideProps {
  clipId: VoiceClipId;
  locale?: AudioLocale;
  /** Set true only after a user tap (e.g. selecting a language card) to respect browser autoplay rules. */
  autoPlayAfterTap?: boolean;
  onHighlightField?: (fieldId: string | null) => void;
  onMuteChange?: (muted: boolean) => void;
  className?: string;
}

export function AudioGuide({
  clipId,
  locale = "en",
  autoPlayAfterTap = false,
  onHighlightField,
  onMuteChange,
  className = "",
}: AudioGuideProps) {
  const [state, setState] = useState<AudioGuideState>("paused");
  const clip = getVoiceClip(clipId, locale);

  useEffect(() => {
    if (readVoiceGuideMuted()) {
      setState("muted");
    }
  }, []);

  const handlePlay = useCallback(
    (fromStart = false) => {
      if (readVoiceGuideMuted()) {
        writeVoiceGuideMuted(false);
        onMuteChange?.(false);
      }
      void playVoiceClip(clipId, locale, {
        fromStart,
        onStateChange: setState,
        onHighlight: onHighlightField,
      });
    },
    [clipId, locale, onHighlightField, onMuteChange],
  );

  const handleTogglePlay = useCallback(() => {
    if (state === "playing") {
      pauseVoiceClip();
      return;
    }
    handlePlay(false);
  }, [state, handlePlay]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = state !== "muted";
    writeVoiceGuideMuted(nextMuted);
    onMuteChange?.(nextMuted);
    if (nextMuted) {
      stopVoiceClip();
      setState("muted");
    } else {
      setState("paused");
    }
  }, [state, onMuteChange]);

  useEffect(() => {
    if (autoPlayAfterTap && !readVoiceGuideMuted()) {
      void playVoiceClip(clipId, locale, {
        fromStart: true,
        onStateChange: setState,
        onHighlight: onHighlightField,
      });
    }
    return () => {
      stopVoiceClip();
    };
  }, [clipId, locale, autoPlayAfterTap, onHighlightField]);

  const isPlaying = state === "playing";
  const isMuted = state === "muted";

  return (
    <section
      aria-label="Voice guide"
      className={[
        "rounded-[var(--radius-lg)] border border-line bg-surface p-4 shadow-sm",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Button
            variant={isPlaying ? "accent" : "primary"}
            iconOnly
            aria-label={isPlaying ? "Pause voice guide" : "Play voice guide"}
            onClick={handleTogglePlay}
          >
            <Icon name={isPlaying ? "pause" : "play"} size={20} />
          </Button>

          <div className="flex items-center gap-1" aria-hidden="true">
            {[12, 20, 14, 22, 12].map((height, idx) => (
              <span
                key={idx}
                style={{ height: `${height}px` }}
                className={[
                  "w-1 rounded-full transition-colors",
                  isPlaying
                    ? "bg-brand animate-pulse motion-reduce:animate-none"
                    : "bg-line-strong/60",
                ].join(" ")}
              />
            ))}
          </div>

          <span className="text-[13px] font-bold text-ink-secondary">
            {isMuted
              ? "Voice muted"
              : isPlaying
                ? "Listening…"
                : "Tap to listen"}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="medium"
            onClick={() => handlePlay(true)}
            aria-label="Replay voice guide from start"
          >
            Replay
          </Button>
          <Button
            variant="ghost"
            iconOnly
            aria-label={isMuted ? "Unmute voice guide" : "Mute voice guide"}
            onClick={handleToggleMute}
          >
            <Icon name={isMuted ? "volume-mute" : "volume"} size={20} />
          </Button>
        </div>
      </div>

      {/* Captions are always visible even when muted or if audio files are unavailable */}
      <p
        aria-live="polite"
        className="mt-3 rounded-[var(--radius-sm)] bg-canvas px-3.5 py-2.5 text-[14px] font-medium leading-relaxed text-ink"
      >
        {clip.source.caption}
      </p>
    </section>
  );
}
