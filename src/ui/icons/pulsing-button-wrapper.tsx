import * as React from "react";
import { StyleSheet } from "react-native";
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

// The default "tap me" ring colour, first designed for the language selection
// screen's confirmation button. Other screens can pass their own `color`.
const DEFAULT_PULSE_COLOR = SECTION_COLORS.speaking.primary;
const PULSE_BORDER_WIDTH = 4;
const PULSE_DURATION = 1500;

// The nudge: two quick grow-and-settle bounces (4 steps, about 0.5 s) while
// the ring flashes at full opacity. It is a bounce, not a side-to-side shake,
// because a shake already means "wrong answer" on the quiz screens.
const NUDGE_SCALE = 1.15;
const NUDGE_STEP_DURATION = 125;
const NUDGE_DURATION = NUDGE_STEP_DURATION * 4;
const NUDGE_RING_OPACITY = 1;
const NUDGE_GROW = {
  duration: NUDGE_STEP_DURATION,
  easing: Easing.out(Easing.quad),
};
const NUDGE_SETTLE = {
  duration: NUDGE_STEP_DURATION,
  easing: Easing.inOut(Easing.quad),
};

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
  /**
   * Change this number to nudge the button once more: it bounces and its ring
   * flashes. The value it mounts with plays nothing.
   */
  nudgeKey?: number;
  /** Ring colour. Defaults to the language screen's yellow. */
  color?: string;
  /** Size of the wrapped button; the ring is drawn just outside it. */
  width: number;
  height: number;
  children: React.ReactNode;
};

/**
 * Draws a pulsing ring around a round button to invite a tap, and can bounce
 * the button as a "tap me" nudge.
 */
export const PulsingButtonWrapper = ({
  isActive,
  nudgeKey = 0,
  color = DEFAULT_PULSE_COLOR,
  width,
  height,
  children,
}: PulsingButtonWrapperProps) => {
  const pulseOpacity = useSharedValue(0);
  const nudgeScale = useSharedValue(1);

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

  // Remember the last nudge we played, so mounting or re-rendering doesn't
  // play one.
  const playedNudgeKey = React.useRef(nudgeKey);
  React.useEffect(() => {
    if (nudgeKey === playedNudgeKey.current) {
      return;
    }
    playedNudgeKey.current = nudgeKey;

    // Assigning a new animation replaces the running one and starts from the
    // current scale, so rapid nudges restart smoothly instead of stacking up.
    nudgeScale.value = withSequence(
      withTiming(NUDGE_SCALE, NUDGE_GROW),
      withTiming(1, NUDGE_SETTLE),
      withTiming(NUDGE_SCALE, NUDGE_GROW),
      withTiming(1, NUDGE_SETTLE),
    );

    // Flash the ring only while it is showing, then resume the pulse.
    if (isActive) {
      pulseOpacity.value = withSequence(
        withTiming(NUDGE_RING_OPACITY, { duration: NUDGE_STEP_DURATION }),
        // Hold the flash until the bounce has settled.
        withTiming(NUDGE_RING_OPACITY, {
          duration: NUDGE_DURATION - NUDGE_STEP_DURATION,
        }),
        pulseAnimation(),
      );
    }
  }, [nudgeKey, isActive, nudgeScale, pulseOpacity]);

  const ringStyle = useAnimatedStyle(() => ({
    opacity: pulseOpacity.value,
  }));

  const nudgeStyle = useAnimatedStyle(() => ({
    transform: [{ scale: nudgeScale.value }],
  }));

  const ringWidth = width + PULSE_BORDER_WIDTH * 4; // Leaves a gap around the button
  const ringHeight = height + PULSE_BORDER_WIDTH * 4;

  return (
    <Animated.View style={[styles.container, nudgeStyle]}>
      <Animated.View
        style={[
          styles.ring,
          {
            width: ringWidth,
            height: ringHeight,
            borderRadius: ringWidth / 2,
            borderColor: color,
          },
          ringStyle,
        ]}
      />
      {children}
    </Animated.View>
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
  },
});
