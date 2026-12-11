import type { AudioPlayer } from "expo-audio";
import { create } from "zustand";

import { createSelectors } from "@/core/utils";

/**
 * The app's audio store. It holds the current sound, and guarantees that only
 * one registered sound plays at a time: registering a sound stops the one
 * before it.
 *
 * A sound's `onStop` tells its owner (e.g. to stop its ring) that the store
 * cut the sound off. It is not called when the sound ends by itself or when
 * its owner releases it; owners handle those cases themselves.
 */
interface AudioState {
  currentSound: AudioPlayer | null;
  onCurrentSoundStop: (() => void) | null;
  // Mirrors currentSound's real `playing` flag; KeepAwakeWhileAudio watches it
  isPlaying: boolean;
  /** Stops and releases the current sound, and calls its `onStop`. */
  stopAllAudio: () => Promise<void>;
  /**
   * Makes `sound` the current sound. If a different sound was current, it is
   * first stopped and released and its `onStop` is called, exactly as
   * `stopAllAudio()` would do. Registering the current sound again only
   * replaces its `onStop`. Synchronous, so no other sound can start in between.
   */
  registerSound: (sound: AudioPlayer, onStop?: () => void) => void;
  /** Forgets the current sound without stopping it or calling its `onStop`. */
  clearCurrentSound: () => void;
}

// currentSound's playbackStatusUpdate subscription
let currentSoundSubscription: ReturnType<AudioPlayer["addListener"]> | null =
  null;

const unsubscribeCurrentSound = () => {
  currentSoundSubscription?.remove();
  currentSoundSubscription = null;
};

// Stops the player and frees its native resources. Safe to call more than once.
export const releasePlayer = (player: AudioPlayer) => {
  // expo-audio sends no status update on release, so drop it from the store here
  if (useAudioStoreBase.getState().currentSound === player) {
    useAudioStoreBase.getState().clearCurrentSound();
  }
  try {
    player.pause();
    player.remove();
  } catch (e) {
    // Ignore error if player is already released
  }
  player.release();
};

const useAudioStoreBase = create<AudioState>()((set, get) => {
  // Stops and releases the current sound, then tells its owner through onStop.
  // Synchronous, so registerSound can use it without leaving a gap.
  const stopCurrentSound = () => {
    const { currentSound, onCurrentSoundStop } = get();
    if (currentSound) {
      try {
        releasePlayer(currentSound);
      } catch (error) {
        console.warn("[AudioStore] Error stopping audio:", error);
      }
      set({ currentSound: null, onCurrentSoundStop: null, isPlaying: false });
      // expo-audio emits no status update on release, so tell the owner directly
      onCurrentSoundStop?.();
    }
  };

  return {
    currentSound: null,
    onCurrentSoundStop: null,
    isPlaying: false,

    // Async only for its many `await` callers; the work is done before it returns
    stopAllAudio: async () => {
      stopCurrentSound();
    },

    registerSound: (sound: AudioPlayer, onStop?: () => void) => {
      // The one-sound-at-a-time guarantee: cut off the sound this one
      // replaces, so callers don't have to call stopAllAudio() first
      if (get().currentSound !== sound) {
        stopCurrentSound();
      }

      unsubscribeCurrentSound();
      currentSoundSubscription = sound.addListener(
        "playbackStatusUpdate",
        (status) => {
          // Ignore a player that has since been replaced
          if (get().currentSound !== sound) return;
          if (get().isPlaying !== status.playing) {
            set({ isPlaying: status.playing });
          }
        },
      );
      set({
        currentSound: sound,
        onCurrentSoundStop: onStop ?? null,
        isPlaying: sound.playing,
      });
    },

    clearCurrentSound: () => {
      unsubscribeCurrentSound();
      set({ currentSound: null, onCurrentSoundStop: null, isPlaying: false });
    },
  };
});

export const useAudioStore = createSelectors(useAudioStoreBase);

export const audioStoreActions = {
  stopAllAudio: () => useAudioStoreBase.getState().stopAllAudio(),
  registerSound: (sound: AudioPlayer, onStop?: () => void) =>
    useAudioStoreBase.getState().registerSound(sound, onStop),
  clearCurrentSound: () => useAudioStoreBase.getState().clearCurrentSound(),
};

/**
 * For taps that leave a screen: stops the current sound, then calls
 * `navigate` (e.g. `() => router.push(...)`).
 *
 * NavigationAudioHandler (app/_layout.tsx) also stops audio on every route
 * change, but only after the next screen has drawn, so the old sound would
 * play on after the tap for as long as that takes (up to about half a second
 * when opening a lesson from Home). Stopping here ends it at the tap instead.
 *
 * The stop is not awaited, so navigation never waits for it. It needs no
 * await anyway: stopAllAudio() finishes its work before it returns.
 */
export const stopAudioAndNavigate = (navigate: () => void) => {
  audioStoreActions.stopAllAudio();
  navigate();
};
