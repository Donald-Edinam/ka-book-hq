import {
  type AudioSource,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { Play, RotateCcw, Volume2, VolumeX } from 'lucide-react-native';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  VOICE_CLIPS,
  type VoiceClipId,
  type VoiceLanguage,
} from '@/src/lib/audioManifest';
import {
  getOnboardingVoicePrefs,
  setOnboardingVoicePrefs,
  subscribeOnboardingVoicePrefs,
} from '@/src/lib/onboardingVoice';
import { colors } from '@/src/theme/tokens';

let audioModeConfigured = false;
function ensureAudioMode() {
  if (audioModeConfigured) return;
  audioModeConfigured = true;
  void setAudioModeAsync({ playsInSilentMode: true }).catch(() => {
    // Best-effort audio session config
  });
}

export interface AnimatedWaveformProps {
  playing: boolean;
  color?: string;
  barWidth?: number;
  maxHeight?: number;
}

const BAR_CONFIGS = [
  { min: 0.25, max: 0.75, duration: 360, delay: 0 },
  { min: 0.35, max: 1.0, duration: 420, delay: 90 },
  { min: 0.2, max: 0.85, duration: 340, delay: 170 },
  { min: 0.4, max: 1.0, duration: 450, delay: 60 },
  { min: 0.25, max: 0.7, duration: 380, delay: 130 },
];

export function AnimatedWaveform({
  playing,
  color = colors.bgAccent,
  barWidth = 3,
  maxHeight = 16,
}: AnimatedWaveformProps) {
  const anims = useRef(
    BAR_CONFIGS.map((cfg) => new Animated.Value(cfg.min)),
  ).current;

  useEffect(() => {
    if (!playing) {
      for (let i = 0; i < anims.length; i++) {
        anims[i].stopAnimation();
        anims[i].setValue(BAR_CONFIGS[i].min);
      }
      return;
    }

    const loops = anims.map((val, idx) => {
      const cfg = BAR_CONFIGS[idx];
      return Animated.loop(
        Animated.sequence([
          Animated.delay(cfg.delay),
          Animated.timing(val, {
            toValue: cfg.max,
            duration: cfg.duration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(val, {
            toValue: cfg.min,
            duration: cfg.duration,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
    });

    for (const loop of loops) loop.start();
    return () => {
      for (const loop of loops) loop.stop();
    };
  }, [playing, anims]);

  return (
    <View style={[styles.wave, { height: maxHeight }]}>
      {anims.map((scaleY, idx) => (
        <Animated.View
          key={idx}
          style={[
            styles.bar,
            {
              width: barWidth,
              height: maxHeight,
              backgroundColor: color,
              transform: [{ scaleY }],
            },
          ]}
        />
      ))}
    </View>
  );
}

export interface AudioGuideButtonProps {
  clipId: VoiceClipId;
  language?: VoiceLanguage;
  source?: AudioSource | null;
  muted?: boolean;
  onMuteChange?: (muted: boolean) => void;
  autoPlay?: boolean;
}

export function AudioGuideButton({
  clipId,
  language: propLanguage,
  source: propSource = null,
  muted: controlledMuted,
  onMuteChange,
  autoPlay = false,
}: AudioGuideButtonProps) {
  const [sharedPrefs, setSharedPrefs] = useState(getOnboardingVoicePrefs);
  const [ttsSpeaking, setTtsSpeaking] = useState(false);

  useEffect(() => {
    ensureAudioMode();
    return subscribeOnboardingVoicePrefs(setSharedPrefs);
  }, []);

  const language = propLanguage ?? sharedPrefs.language;
  const muted = controlledMuted ?? sharedPrefs.muted;

  const meta = VOICE_CLIPS[clipId];
  const caption = meta.caption[language];
  const label = meta.label[language];
  const effectiveSource = propSource ?? meta.source[language];

  const player = useAudioPlayer(effectiveSource);
  const status = useAudioPlayerStatus(player);
  const isPlaying =
    !muted && (Boolean(effectiveSource && status.playing) || ttsSpeaking);

  const speakCaption = useCallback(() => {
    Speech.stop();
    setTtsSpeaking(true);
    Speech.speak(caption, {
      language: language === 'en' ? 'en-GH' : 'en-GB',
      rate: 0.94,
      pitch: 1.0,
      onStart: () => setTtsSpeaking(true),
      onDone: () => setTtsSpeaking(false),
      onStopped: () => setTtsSpeaking(false),
      onError: () => setTtsSpeaking(false),
    });
  }, [caption, language]);

  const stopAll = useCallback(() => {
    Speech.stop();
    setTtsSpeaking(false);
    if (effectiveSource) {
      player.pause();
    }
  }, [effectiveSource, player]);

  useEffect(() => {
    if (autoPlay && !muted) {
      if (effectiveSource) {
        void player.seekTo(0);
        player.play();
      } else {
        speakCaption();
      }
    }
    return () => {
      stopAll();
    };
  }, [autoPlay, muted, effectiveSource, player, speakCaption, stopAll]);

  function togglePlayPause() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (muted) {
      setOnboardingVoicePrefs({ muted: false });
      onMuteChange?.(false);
      if (effectiveSource) {
        void player.seekTo(0);
        player.play();
      } else {
        speakCaption();
      }
      return;
    }

    if (effectiveSource) {
      if (status.playing) {
        player.pause();
      } else {
        player.play();
      }
      return;
    }

    if (ttsSpeaking) {
      Speech.stop();
      setTtsSpeaking(false);
    } else {
      speakCaption();
    }
  }

  function handleReplay() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (effectiveSource) {
      void player.seekTo(0);
      player.play();
    } else {
      speakCaption();
    }
  }

  function handleToggleMute() {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const next = !muted;
    setOnboardingVoicePrefs({ muted: next });
    onMuteChange?.(next);
    if (next) {
      stopAll();
    } else if (effectiveSource) {
      void player.seekTo(0);
      player.play();
    } else {
      speakCaption();
    }
  }

  return (
    <View style={[styles.card, muted ? styles.cardMuted : styles.cardActive]}>
      {/* Voice Icon Circle */}
      <Pressable
        onPress={togglePlayPause}
        accessibilityLabel={
          muted
            ? 'Turn voice guide on'
            : isPlaying
              ? 'Pause voice guide'
              : 'Play voice guide'
        }
        style={[
          styles.iconCircle,
          muted ? styles.circleMuted : styles.circleAccent,
        ]}
      >
        {muted ? (
          <VolumeX size={20} color={colors.textPrimary} />
        ) : isPlaying ? (
          <Volume2 size={20} color={colors.bgBrandStrong} />
        ) : (
          <Play size={20} color={colors.bgBrandStrong} />
        )}
      </Pressable>

      {/* Label + Wave + Caption */}
      <View style={styles.textWrap}>
        <View style={styles.labelRow}>
          <Text style={muted ? styles.labelMuted : styles.labelActive}>
            {muted ? 'VOICE OFF · CAPTIONS ON' : label}
          </Text>
          {isPlaying && (
            <AnimatedWaveform
              playing={isPlaying}
              color={colors.bgAccent}
              barWidth={3}
              maxHeight={15}
            />
          )}
        </View>
        <Text style={muted ? styles.captionMuted : styles.captionActive}>
          {caption}
        </Text>
      </View>

      {/* Controls */}
      <View style={styles.controls}>
        {!muted ? (
          <>
            <Pressable
              onPress={handleReplay}
              accessibilityLabel="Replay voice guide"
              style={styles.ctrlBtnDark}
            >
              <RotateCcw size={17} color="#F6F0E4" />
            </Pressable>
            <Pressable
              onPress={handleToggleMute}
              accessibilityLabel="Mute voice guide"
              style={styles.ctrlBtnDark}
            >
              <VolumeX size={17} color="#F6F0E4" />
            </Pressable>
          </>
        ) : (
          <Pressable
            onPress={handleToggleMute}
            accessibilityLabel="Turn voice guide on"
            style={styles.ctrlBtnLight}
          >
            <Volume2 size={17} color={colors.bgBrand} />
          </Pressable>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: 20,
    width: '100%',
  },
  cardActive: {
    backgroundColor: colors.bgBrandStrong,
  },
  cardMuted: {
    backgroundColor: colors.bgSurface,
    borderWidth: 1,
    borderColor: colors.borderDefault,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleAccent: {
    backgroundColor: colors.bgAccent,
  },
  circleMuted: {
    backgroundColor: '#ECE4D3',
  },
  textWrap: {
    flex: 1,
    gap: 4,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  labelActive: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.7,
    color: colors.bgAccent,
  },
  labelMuted: {
    fontSize: 11.5,
    fontFamily: 'Manrope_700Bold',
    letterSpacing: 0.7,
    color: colors.textSecondary,
  },
  wave: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  bar: {
    width: 3,
    borderRadius: 1.5,
    backgroundColor: colors.bgAccent,
  },
  captionActive: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    lineHeight: 20,
    color: '#F6F0E4',
  },
  captionMuted: {
    fontSize: 14.5,
    fontFamily: 'Manrope_600SemiBold',
    lineHeight: 20,
    color: colors.textPrimary,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  ctrlBtnDark: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctrlBtnLight: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#EAF3EE',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
