import * as React from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";

import { SECTION_COLORS } from "@/constants/routes";

// The "tap me" ring, first designed for the language selection screen's
// confirmation button.
const PULSE_BORDER_COLOR = SECTION_COLORS.speaking.primary;
const PULSE_BORDER_WIDTH = 4;
const PULSE_DURATION = 1500;

// Endless pulse, starting from the ring's current opacity: up to 0.7, down to
// 0.2, and on (the reversed repeat restarts the same sequence from 0.2).
const pulseAnimation = () =>
  withRepeat(
    withSequence(
      withTiming(0.7, {
        duration: PULSE_DURATION / 2,
        easing: Easing.inOut(Easing.ease),
      }),
      withTiming(0.2, {
        duration: PULSE_DURATION / 2,
        easing: Easing.inOut(Easing.ease),
      }),
    ),
    -1, // Infinite repeat
    true, // Reverse direction
  );

type PulsingButtonWrapperProps = {
  /** Shows the pulsing ring. Switching it off fades the ring out. */
  isActive: boolean;
  /** Size of the wrapped button; the ring is drawn just outside it. */
  width: number;
  height: number;
  children: React.ReactNode;
};

/**
 * Draws a pulsing ring around a round button to invite a tap.
 */
export const PulsingButtonWrapper = ({
  isActive,
  width,
  height,
  children,
}: PulsingButtonWrapperProps) => {
  const pulseOpacity = useSharedValue(0);

  React.useEffect(() => {
    if (isActive) {
      pulseOpacity.value = pulseAnimation();
    } else {
      cancelAnimation(pulseOpacity);
      pulseOpacity.value = withTiming(0, { duration: 300 });
    }
    return () => {
      cancelAnimation(pulseOpacity);
    };
  }, [isActive, pulseOpacity]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
  }));

  const ringWidth = width + PULSE_BORDER_WIDTH * 4; // Leaves a gap around the button
  const ringHeight = height + PULSE_BORDER_WIDTH * 4;

  return (
    <View style={styles.container}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: ringWidth,
            height: ringHeight,
            borderRadius: ringWidth / 2,
          },
          ringStyle,
        ]}
      />
      {children}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
  },
  ring: {
    position: "absolute",
    borderWidth: PULSE_BORDER_WIDTH,
    borderColor: PULSE_BORDER_COLOR,
  },
});
