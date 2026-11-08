import type { AudioPlayer } from "expo-audio";
import { create } from "zustand";

import { createSelectors } from "@/core/utils";

interface AudioState {
  currentSound: AudioPlayer | null;
  onCurrentSoundStop: (() => void) | null;
  // Mirrors currentSound's real `playing` flag; KeepAwakeWhileAudio watches it
  isPlaying: boolean;
  stopAllAudio: () => Promise<void>;
  registerSound: (sound: AudioPlayer, onStop?: () => void) => Promise<void>;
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

const useAudioStoreBase = create<AudioState>()((set, get) => ({
  currentSound: null,
  onCurrentSoundStop: null,
  isPlaying: false,

  stopAllAudio: async () => {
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
  },

  registerSound: async (sound: AudioPlayer, onStop?: () => void) => {
    // register the new sound - caller is responsible for stopping previous audio first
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
}));

export const useAudioStore = createSelectors(useAudioStoreBase);

export const audioStoreActions = {
  stopAllAudio: () => useAudioStoreBase.getState().stopAllAudio(),
  registerSound: (sound: AudioPlayer, onStop?: () => void) =>
    useAudioStoreBase.getState().registerSound(sound, onStop),
  clearCurrentSound: () => useAudioStoreBase.getState().clearCurrentSound(),
};
