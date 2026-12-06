import { useRef } from "react";
import {
  type GestureResponderEvent,
  Pressable,
  type PressableProps,
} from "react-native";

// Many learners are new to touch screens: they often tap a button twice, or
// slide a finger across it while trying to scroll. A plain Pressable counts
// both as presses, so Home opened a screen on a sideways swipe or twice on a
// double tap, and a double tap on a video's Play button paused it at once.
// GuardedPressable lets through only one real tap per tap burst.

/**
 * How long (ms) after an accepted tap every GuardedPressable ignores further
 * taps. Covers the second tap of a double tap (usually 100-300 ms after the
 * first) without getting in the way of a deliberate next tap.
 * Measured with the touches' own time stamps, not when the app handles them:
 * on a video screen that can lag by over half a second, which would make a
 * quick double tap look slow.
 */
export const TAP_GUARD_MS = 500;

/**
 * How far (dp on Android, pt on iOS) the finger may move between touching
 * the button and lifting off it and still count as a tap. A sideways swipe
 * across a banner doesn't scroll Home's list, so without this limit it would
 * open the banner when the finger lifts.
 */
export const TAP_MAX_MOVE = 20;

// One window for the whole app, not one per button: the later taps of a
// burst often land on whatever replaced the button that was tapped (the
// video under the Play button, the screen that just opened).
let lastAcceptedTapAt = -Infinity;

/**
 * A Pressable whose onPress only fires for a real tap: the finger stayed
 * within TAP_MAX_MOVE, and no other guarded tap was accepted in the last
 * TAP_GUARD_MS. Takes the same props as Pressable.
 */
export const GuardedPressable = ({
  onPressIn,
  onPress,
  ...pressableProps
}: PressableProps) => {
  const pressInPointRef = useRef<{ x: number; y: number } | null>(null);

  const handlePressIn = (event: GestureResponderEvent) => {
    const { pageX, pageY } = event.nativeEvent;
    pressInPointRef.current = { x: pageX, y: pageY };
    onPressIn?.(event);
  };

  const handlePress = (event: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = event.nativeEvent;
    const pressInPoint = pressInPointRef.current;
    pressInPointRef.current = null;

    // The finger slid across the button: a swipe, not a tap
    if (
      pressInPoint &&
      Math.hypot(pageX - pressInPoint.x, pageY - pressInPoint.y) > TAP_MAX_MOVE
    ) {
      return;
    }

    // A press that doesn't come from a touch (e.g. a screen reader's activate
    // action) may have no touch time stamp: let it through rather than guess.
    if (typeof timestamp === "number") {
      if (timestamp - lastAcceptedTapAt < TAP_GUARD_MS) {
        return;
      }
      lastAcceptedTapAt = timestamp;
    }

    onPress?.(event);
  };

  return (
    <Pressable
      {...pressableProps}
      onPressIn={handlePressIn}
      onPress={handlePress}
    />
  );
};
