import type { AudioPlayer, AudioSource } from "expo-audio";
import { createAudioPlayer } from "expo-audio";
import * as React from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { audioStoreActions, releasePlayer } from "@/core/store/audio";

type AnimatedAudioButtonProps = {
  width?: number;
  height?: number;
  audioSource: AudioSource | string;
  children: React.ReactNode;
  borderColor?: string;
  borderWidth?: number;
  breatheDuration?: number;
  onPress?: () => void;
  disabled?: boolean;
  // Stops this button's sound when it turns true, for a button that stays
  // mounted but whose sound must end, e.g. on the spelling card as it flips
  // over to the word's picture
  shouldStopSound?: boolean;
};

export const AnimatedAudioButton = ({
  width = 40,
  height = 40,
  audioSource,
  children,
  borderColor = "#4CAF50",
  borderWidth = 4,
  breatheDuration = 2000,
  onPress,
  disabled,
  shouldStopSound = false,
}: AnimatedAudioButtonProps) => {
  // This button's own player. A ref, not state, so that a second tap that
  // comes before React re-renders still finds and releases the first player.
  const playerRef = React.useRef<AudioPlayer | null>(null);

  const borderOpacity = useSharedValue(0);

  // Stops and frees this button's player. If it is still the store's current
  // sound, the store forgets it without calling its onStop.
  const releaseOwnPlayer = React.useCallback(() => {
    const player = playerRef.current;
    playerRef.current = null;
    if (player) {
      try {
        releasePlayer(player);
      } catch (e) {
        // Ignore error if the player is already released
      }
    }
  }, []);

  // Release the player when the button unmounts
  React.useEffect(() => releaseOwnPlayer, [releaseOwnPlayer]);

  const stopAnimation = React.useCallback(() => {
    cancelAnimation(borderOpacity);
    borderOpacity.value = withTiming(0, { duration: 500 });
  }, [borderOpacity]);

  // The owner asks for this button's sound to stop (see shouldStopSound)
  React.useEffect(() => {
    if (!shouldStopSound || !playerRef.current) return;
    releaseOwnPlayer();
    stopAnimation();
  }, [shouldStopSound, releaseOwnPlayer, stopAnimation]);

  const startBreathingAnimation = () => {
    borderOpacity.value = withSequence(
      withTiming(0.6, { duration: breatheDuration / 2, easing: Easing.ease }),
      withRepeat(
        withSequence(
          withTiming(1, { duration: breatheDuration / 2, easing: Easing.ease }),
          withTiming(0.6, {
            duration: breatheDuration / 2,
            easing: Easing.ease,
          }),
        ),
        -1,
      ),
    );
  };

  // Deliberately synchronous: stopping other audio, then creating, registering
  // and playing this button's sound all happen in one step with no await in
  // between, so no other sound can start in the middle, even on a fast tap.
  const playSound = () => {
    // The previous tap's player may still be playing
    releaseOwnPlayer();
    startBreathingAnimation();

    try {
      const source =
        typeof audioSource === "string" && audioSource.includes("mp3")
          ? { uri: audioSource }
          : audioSource;

      const player = createAudioPlayer(source);
      playerRef.current = player;

      player.addListener("playbackStatusUpdate", (status) => {
        // A late update from a player this button has already let go of
        if (playerRef.current !== player) return;

        if (status.didJustFinish) {
          stopAnimation();
          releaseOwnPlayer();
        }
      });

      // The store stops any other sound (and calls its onStop) before this
      // one plays. If another sound cuts this one off later, the store
      // releases this player and calls the onStop given here.
      audioStoreActions.registerSound(player, () => {
        if (playerRef.current !== player) return;
        playerRef.current = null;
        stopAnimation();
      });

      player.play();
    } catch (error) {
      console.error("Error playing sound:", error);
      releaseOwnPlayer();
      stopAnimation();
      return;
    }

    // Callers rely on onPress coming after the sound has started
    onPress?.();
  };

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: borderOpacity.value,
  }));

  return (
    <TouchableOpacity onPress={playSound} disabled={disabled}>
      <View style={[styles.container]}>
        <Animated.View
          style={[
            styles.border,
            {
              borderColor,
              borderWidth,
              width: width + borderWidth * 2,
              height: height + borderWidth * 2,
              borderRadius: (width + borderWidth * 2) / 2,
            },
            animatedStyle,
          ]}
        />
        {children}
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
  border: {
    position: "absolute",
    borderStyle: "solid",
  },
  button: {
    zIndex: 2,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "white",
    borderRadius: 999,
  },
});
