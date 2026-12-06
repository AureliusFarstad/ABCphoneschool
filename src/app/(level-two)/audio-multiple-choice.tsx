import type { AudioPlayer } from "expo-audio";
import { createAudioPlayer } from "expo-audio";
import React, { useCallback, useEffect, useRef, useState } from "react";
import type { ViewInstance } from "react-native";
import { StyleSheet, Text, View } from "react-native";
import {
  Gesture,
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import type { SharedValue } from "react-native-reanimated";
import Reanimated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";

import {
  BLENDING_WORD_LIST_BY_LEVEL,
  requireEnglishAudioForWord,
  requireImageForWord,
  requireNativeAudioForWord,
} from "@/assets/blending";
import { APP_COLORS } from "@/constants/routes";
import { useGuideAudio } from "@/core/hooks/useGuideAudio";
import { audioStoreActions, releasePlayer } from "@/core/store/audio";
import GuidanceAudioHeader from "@/ui/core/headers/guidance-audio";
import { useLetterCase } from "@/ui/core/headers/letter-case-context";
import { AnimatedAudioButton } from "@/ui/icons/animated-audio-button-wrapper";
import type { ButtonColorProps } from "@/ui/icons/circular/color-scheme";
import { EnglishButton } from "@/ui/icons/circular/english-button";
import { NativeButton } from "@/ui/icons/circular/native-button";
import { globalStyles } from "@/ui/styles";
import { IS_SMALL_SCREEN } from "@/utils/layout";

import { SECTION_COLOR } from "./_layout";

// TODO: PLUG IN NATIVE AUDIO SOURCES...

// ------------------------------------------------------------
// TYPE DEFINITIONS
// ------------------------------------------------------------

type ButtonItem = {
  // Used for draggable buttons
  id: string;
  word: string;
};

type Position = {
  x: number;
  y: number;
  width?: number;
  height?: number;
};

// COLORS: Maybe move to icons folder were ButtonColorProps is from.

// Button color configurations # TODO: Refactor out colors to constants
const BUTTON_COLORS: ButtonColorProps[] = [
  {
    // Pink
    primaryColor: "#FFABDE",
    offwhiteColor: "#FAFAFA",
    offblackColor: "#3F3F46",
    secondaryColor: "#D282AE",
    backgroundColor: "#FFF0F6",
  },
  {
    // Purple
    primaryColor: "#C385F8",
    offwhiteColor: "#FAFAFA",
    offblackColor: "#3F3F46",
    secondaryColor: "#9A7DE0",
    backgroundColor: "#F5F0FF",
  },
  {
    // Orange
    primaryColor: "#F69F4E",
    offwhiteColor: "#FAFAFA",
    offblackColor: "#3F3F46",
    secondaryColor: "#FAE7D6",
    backgroundColor: "#EFF6FF", // Unused color
  },
];

// TODO: Move to layout
const NATIVE_BUTTON_COLOR: ButtonColorProps = {
  primaryColor: SECTION_COLOR.sectionPrimaryColor,
  secondaryColor: SECTION_COLOR.sectionSecondaryColor,
  offwhiteColor: SECTION_COLOR.appWhiteColor,
  offblackColor: SECTION_COLOR.appBlackColor,
  backgroundColor: SECTION_COLOR.appGreyColor,
};

// Feedback color configurations
const CORRECT_COLORS: ButtonColorProps = {
  primaryColor: "#62CC82",
  offwhiteColor: "#FAFAFA",
  offblackColor: "#3F3F46",
  secondaryColor: "#2E8B57",
  backgroundColor: "#E8F5E9",
};

const INCORRECT_COLORS: ButtonColorProps = {
  primaryColor: "#FF5A5F",
  offwhiteColor: "#FAFAFA",
  offblackColor: "#3F3F46",
  secondaryColor: "#D32F2F",
  backgroundColor: "#FFEBEE",
};

const DISABLED_COLORS: ButtonColorProps = {
  primaryColor: "#F2EFF0",
  offwhiteColor: "#FAFAFA",
  offblackColor: "#D4D4D8",
  secondaryColor: "#888888",
  backgroundColor: "#F5F5F5",
};

// Props for the DraggableButton component
interface DraggableButtonProps {
  item: ButtonItem;
  disabled?: boolean;
  isLockedByGame?: boolean;
  onAudioPlay: () => void;
  onDragStart: () => void;
  onDragEnd: (position: Position, isInTarget: boolean) => void;
  buttonColor: ButtonColorProps;
  targetPosition: Position | null;
  // The card's rectangle on screen: a drop counts only inside it
  destinationArea: Position | null;
  isPlaced?: boolean;
  isCorrect?: boolean | null;
  isPlaying?: boolean;
  onMarkDisabled?: (buttonId: string) => void;
  breatheDuration?: number;
  animationBorderColor?: string;
  animationBorderWidth?: number;
}

// ------------------------------------------------------------
// CONSTANTS
// ------------------------------------------------------------

type GameSet = {
  correctAnswer: string;
  options: string[];
};

// TODO: Not sure if we want to generate these or have a static list...
const generatedGameSets: GameSet[] = BLENDING_WORD_LIST_BY_LEVEL.LEVEL_1.map(
  (word: string) => {
    return {
      correctAnswer: word,
      options: BLENDING_WORD_LIST_BY_LEVEL.LEVEL_1.filter(
        (option) => option !== word,
      )
        .slice(0, 2)
        .concat(word),
    };
  },
);

// Layout and animation constants
const BUTTON_SIZE: number = 80;
const FLASHCARD_HEIGHT: number = 350;
const DRAG_DELAY_MS: number = 100;
// Longest still press that counts as a tap on an audio button (a press that
// moves is a drag). Learners are adults who may not be used to touchscreens,
// and often press slowly or firmly, so allow more time than a quick tap.
const MAX_TAP_HOLD_MS: number = 500;
const INCORRECT_FEEDBACK_DURATION_MS: number = 2000;
const SPRING_CONFIG: { damping: number; stiffness: number } = {
  damping: 15,
  stiffness: 100,
};

// ------------------------------------------------------------
// STYLES
// ------------------------------------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: "column",
    justifyContent: "space-between",
    backgroundColor: APP_COLORS.backgroundgrey,
  },
  flashcardContainer: {
    flex: 1,
    justifyContent: "center", // Center the flashcard vertically
  },
  flashcard: {
    height: IS_SMALL_SCREEN ? FLASHCARD_HEIGHT - 40 : FLASHCARD_HEIGHT,
    // On a short screen the card shrinks to the space above the answers
    // instead of running under them (the picture gives way, see below),
    // keeping a small gap. Taller screens have room to spare, so no change.
    flexShrink: 1,
    marginVertical: 8,
    borderWidth: 2,
    borderColor: SECTION_COLOR.sectionPrimaryColor,
    // Android keeps the drag's dashed border unless this style sets one too
    borderStyle: "solid",
    borderRadius: 12,
    backgroundColor: APP_COLORS.offwhite,
    marginHorizontal: 16,
    padding: 16,
    flexDirection: "column",
  },
  flashcardActive: {
    borderWidth: 2,
    borderColor: SECTION_COLOR.sectionPrimaryColor,
    borderStyle: "dashed",
    backgroundColor: SECTION_COLOR.sectionSecondaryColor,
  },
  imageContainer: {
    width: "100%",
    height: IS_SMALL_SCREEN ? 160 : 200,
    // Gives way first when the card shrinks
    flexShrink: 1,
    backgroundColor: APP_COLORS.backgroundgrey,
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 20,
    position: "relative",
  },
  image: {
    width: 100,
    borderRadius: 8,
  },
  nativeButtonOverlay: {
    position: "absolute",
    top: -10,
    right: -10,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: APP_COLORS.offwhite,
  },
  iconButton: {
    position: "absolute",
    width: 50,
    height: 50,
  },
  iconButtonActive: {
    backgroundColor: SECTION_COLOR.sectionSecondaryColor,
  },
  row: {
    flex: 1, // Take remaining space in the flashcard
    minHeight: BUTTON_SIZE, // Keeps the drop circle whole when the card shrinks
    flexDirection: "row", // Align items in a row
    alignItems: "center", // Center vertically
    justifyContent: "space-evenly", // Space items evenly
  },
  text: {
    fontFamily: "Thomas",
    fontSize: 70,
    lineHeight: 85,
    color: APP_COLORS.offblack,
    textAlign: "center",
  },
  dropCircleContainer: {
    justifyContent: "center", // Center vertically
    alignItems: "center", // Center horizontally
  },
  emptyDropCircle: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    borderWidth: 2,
    borderColor: SECTION_COLOR.sectionPrimaryColor,
    borderStyle: "dashed",
    backgroundColor: SECTION_COLOR.sectionSecondaryColor,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonPool: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-evenly",
    alignItems: "center",
    paddingVertical: 20,
    borderWidth: 2,
    borderColor: SECTION_COLOR.sectionPrimaryColor,
    // borderStyle: "dashed",
    backgroundColor: SECTION_COLOR.sectionSecondaryColor,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  audioButtonContainer: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  animatedBorder: {
    position: "absolute",
    borderStyle: "solid",
    zIndex: -1,
  },
});

// ------------------------------------------------------------
// DRAGGABLE BUTTON COMPONENT
// ------------------------------------------------------------

const DraggableButton: React.FC<DraggableButtonProps> = ({
  item,
  onAudioPlay,
  onDragStart,
  onDragEnd,
  buttonColor,
  targetPosition,
  destinationArea,
  isPlaced,
  isCorrect,
  isPlaying = false,
  disabled = false,
  onMarkDisabled,
  breatheDuration = 2000,
  animationBorderColor = "#4CAF50", // TODO: Refactor our green color?
  animationBorderWidth = 4,
  isLockedByGame = false,
}) => {
  // Track position of button
  const translateX: SharedValue<number> = useSharedValue<number>(0);
  const translateY: SharedValue<number> = useSharedValue<number>(0);
  const savedPosition: SharedValue<{ x: number; y: number }> = useSharedValue<{
    x: number;
    y: number;
  }>({ x: 0, y: 0 });

  // Track if currently dragging
  const isDragging: SharedValue<boolean> = useSharedValue<boolean>(false);

  // Track start time of touch
  const touchStartTime: SharedValue<number> = useSharedValue<number>(0);

  // Animation for audio playback
  const borderOpacity: SharedValue<number> = useSharedValue<number>(0);

  // Track original position (where the button starts in the button pool)
  const buttonRef = useRef<Reanimated.View>(null);
  const [buttonOrigin, setButtonOrigin] = useState<Position | null>(null);

  // On a busy phone the home measures below can run late, after a drag
  // has started. They would then find the answer under the finger instead
  // of at home, and its next drop would land beside the circle. So they
  // measure only while the answer rests at home, and otherwise try again a
  // moment later. A spring back takes seconds to end at exactly 0, so
  // within 1 dp counts as home.
  const isAwayFromHome = useCallback(
    (): boolean =>
      Math.abs(translateX.value) > 1 || Math.abs(translateY.value) > 1,
    [translateX, translateY],
  );

  // Get button's original position
  useEffect(() => {
    const measureButton = () => {
      if (buttonRef.current && isAwayFromHome()) {
        setTimeout(measureButton, 100);
        return;
      }
      if (buttonRef.current) {
        buttonRef.current.measure((x, y, width, height, pageX, pageY) => {
          console.log(`Button ${item.id} measured at:`, {
            x,
            y,
            width,
            height,
            pageX,
            pageY,
          });
          setButtonOrigin({ x: pageX, y: pageY, width, height });
        });
      }
    };

    // Slight delay to ensure component is rendered
    const timerId = setTimeout(measureButton, 100);
    return () => clearTimeout(timerId);
  }, [item.id, isAwayFromHome]);

  // The parent passes new callbacks on every render (a sound ending is
  // enough), so the wrong-answer timer below reads them from refs. As its
  // dependencies, they restarted the timer on each render, and the 2 s
  // feedback could run on for longer.
  const onDragEndRef = useRef(onDragEnd);
  const onMarkDisabledRef = useRef(onMarkDisabled);
  useEffect(() => {
    onDragEndRef.current = onDragEnd;
    onMarkDisabledRef.current = onMarkDisabled;
  });

  // Reset incorrect button after feedback duration
  useEffect(() => {
    let timeoutId: number;

    if (isPlaced === true && isCorrect === false) {
      timeoutId = setTimeout(() => {
        // Reset position with animation
        translateX.value = withSpring(0, SPRING_CONFIG);
        translateY.value = withSpring(0, SPRING_CONFIG);

        // Notify parent component about the reset
        runOnJS(onDragEndRef.current)({ x: 0, y: 0 }, false);

        // Mark the button as disabled
        const markDisabled = onMarkDisabledRef.current;
        if (markDisabled) {
          runOnJS(markDisabled)(item.id);
        }
      }, INCORRECT_FEEDBACK_DURATION_MS);
    }

    // Clean up timeout on unmount or when dependencies change
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [isPlaced, isCorrect, item.id, translateX, translateY]);

  useEffect(() => {
    // Immediately reset position to origin when key/item changes
    translateX.value = 0;
    translateY.value = 0;
    savedPosition.value = { x: 0, y: 0 };

    // Schedule measuring after layout
    const measureButton = () => {
      if (buttonRef.current && isAwayFromHome()) {
        setTimeout(measureButton, 100);
        return;
      }
      if (buttonRef.current) {
        buttonRef.current.measure((x, y, width, height, pageX, pageY) => {
          if (pageX > 0 && pageY > 0) {
            setButtonOrigin({
              x: pageX,
              y: pageY,
              width: width || BUTTON_SIZE,
              height: height || BUTTON_SIZE,
            });
          } else {
            // Retry measurement if it failed
            setTimeout(measureButton, 100);
          }
        });
      }
    };

    // Use a slightly longer delay to ensure layout is complete
    const timerId = setTimeout(measureButton, 200);
    return () => clearTimeout(timerId);
  }, [item.id, translateX, translateY, savedPosition, isAwayFromHome]);

  // Function to stop breathing animation
  const stopAnimation = useCallback(() => {
    cancelAnimation(borderOpacity);
    borderOpacity.value = withTiming(0, { duration: 500 });
  }, [borderOpacity]);

  // Function to start breathing animation
  const startBreathingAnimation = useCallback(() => {
    // Reset opacity before starting animation
    borderOpacity.value = 0;

    // Start the animation sequence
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
  }, [borderOpacity, breatheDuration]);

  // Control animation based on isPlaying prop
  useEffect(() => {
    console.log(`Button ${item.id} isPlaying changed to: ${isPlaying}`);

    if (isPlaying) {
      console.log(`Starting animation for button ${item.id}`);
      startBreathingAnimation();
    } else {
      console.log(`Stopping animation for button ${item.id}`);
      stopAnimation();
    }

    // Add an explicit return function to stop animation on unmount or change
    return () => {
      console.log(`Cleanup animation for button ${item.id}`);
      cancelAnimation(borderOpacity);
      borderOpacity.value = 0;
    };
  }, [
    isPlaying,
    item.id,
    startBreathingAnimation,
    stopAnimation,
    borderOpacity,
  ]);

  // Define tap gesture
  const tapGesture = Gesture.Tap()
    .onStart(() => {
      // No isPlaying check: tapping a button again while its sound plays
      // restarts the sound, because playAudio stops the old clip first
      if (!isDragging.value && !disabled && !isLockedByGame) {
        runOnJS(onAudioPlay)();
      }
    })
    .maxDuration(MAX_TAP_HOLD_MS)
    .enabled(!disabled && !isLockedByGame);

  // Define drag gesture
  const dragGesture = Gesture.Pan()
    .onStart(() => {
      if (disabled || isLockedByGame) return;
      touchStartTime.value = Date.now();
      savedPosition.value = { x: translateX.value, y: translateY.value };
    })
    .onUpdate((event) => {
      if (disabled || isLockedByGame) return;
      if (Date.now() - touchStartTime.value > DRAG_DELAY_MS) {
        if (!isDragging.value) {
          isDragging.value = true;
          runOnJS(onDragStart)();
        }

        translateX.value = savedPosition.value.x + event.translationX;
        translateY.value = savedPosition.value.y + event.translationY;
      }
    })
    .onEnd((event) => {
      if (disabled || isLockedByGame) return;
      if (isDragging.value) {
        const droppedX: number = event.absoluteX;
        const droppedY: number = event.absoluteY;

        // A drop counts only when it lands on the card, as measured on
        // screen (the same check as in audio-multiple-choice-component)
        const isInDropArea: boolean = destinationArea
          ? droppedX >= destinationArea.x &&
            droppedX <= destinationArea.x + (destinationArea.width || 0) &&
            droppedY >= destinationArea.y &&
            droppedY <= destinationArea.y + (destinationArea.height || 0)
          : false;

        isDragging.value = false;

        // The snap to the circle is worked out from the answer's home and
        // the circle's place, which are measured a moment after they appear
        // on screen (the home each round, the circle when the screen opens).
        // A quick drag on a slow phone can beat those measures: that drop is
        // a miss, so the answer springs back and nothing is counted.
        const landsInCircle =
          isInDropArea && targetPosition !== null && buttonOrigin !== null;

        // If we're in the drop area and have a valid target position, snap to target
        if (landsInCircle) {
          // Calculate center points
          const targetCenterX =
            targetPosition.x + (targetPosition.width || BUTTON_SIZE) / 2;
          const targetCenterY =
            targetPosition.y + (targetPosition.height || BUTTON_SIZE) / 2;
          const buttonCenterX =
            buttonOrigin.x + (buttonOrigin.width || BUTTON_SIZE) / 2;
          const buttonCenterY =
            buttonOrigin.y + (buttonOrigin.height || BUTTON_SIZE) / 2;

          // Calculate offset to align centers
          const offsetX = targetCenterX - buttonCenterX;
          const offsetY = targetCenterY - buttonCenterY;

          // Apply spring animation to move to target
          translateX.value = withSpring(offsetX, SPRING_CONFIG);
          translateY.value = withSpring(offsetY, SPRING_CONFIG);
        } else {
          // IMPORTANT: If not in drop area, always snap back to origin
          translateX.value = withSpring(0, SPRING_CONFIG);
          translateY.value = withSpring(0, SPRING_CONFIG);
        }

        // Notify parent component
        runOnJS(onDragEnd)({ x: droppedX, y: droppedY }, landsInCircle);
      }
    });

  // Combine gestures
  const gesture = Gesture.Exclusive(dragGesture, tapGesture);

  // Animation style for position
  const animatedPositionStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: translateX.value },
      { translateY: translateY.value },
    ],
  }));

  // Animation style for breathing border
  const animatedBorderStyle = useAnimatedStyle(() => ({
    opacity: borderOpacity.value,
  }));

  // Determine the button color configuration based on state
  const getButtonColorProps = (): ButtonColorProps => {
    if (disabled) {
      return DISABLED_COLORS;
    }

    if (isPlaced) {
      return isCorrect ? CORRECT_COLORS : INCORRECT_COLORS;
    }

    return buttonColor;
  };

  // Get the current color configuration
  const currentColors = getButtonColorProps();

  // Create props for EnglishButton
  const iconButtonProps: ButtonColorProps = {
    primaryColor: currentColors.primaryColor,
    secondaryColor: currentColors.secondaryColor,
    offwhiteColor: currentColors.offwhiteColor,
    offblackColor: currentColors.offblackColor,
    backgroundColor: currentColors.backgroundColor,
  };

  return (
    <GestureDetector gesture={gesture}>
      <Reanimated.View
        ref={buttonRef}
        style={[styles.audioButtonContainer, animatedPositionStyle]}
      >
        {/* Animated border for audio playback */}
        <Reanimated.View
          style={[
            styles.animatedBorder,
            {
              borderColor: animationBorderColor,
              borderWidth: animationBorderWidth,
              width: BUTTON_SIZE + animationBorderWidth * 2,
              height: BUTTON_SIZE + animationBorderWidth * 2,
              borderRadius: (BUTTON_SIZE + animationBorderWidth * 2) / 2,
            },
            animatedBorderStyle,
          ]}
        />
        <EnglishButton {...iconButtonProps} />
      </Reanimated.View>
    </GestureDetector>
  );
};

// ------------------------------------------------------------
// MAIN COMPONENT
// ------------------------------------------------------------

const DraggableAudioGame: React.FC = () => {
  // State for tracking if the flashcard is in "active" state (being dragged over)
  const [isCardActive, setIsCardActive] = useState<boolean>(false);

  // Store the target drop circle position
  const [targetPosition, setTargetPosition] = useState<Position | null>(null);

  // Track which button is currently placed in the target
  const [placedButtonId, setPlacedButtonId] = useState<string | null>(null);
  const [isCorrectAnswer, setIsCorrectAnswer] = useState<boolean | null>(null);
  const [disabledButtons, setDisabledButtons] = useState<string[]>([]);

  // Audio playback tracking
  const [playingButtonId, setPlayingButtonId] = useState<string | null>(null);
  const currentSound = useRef<AudioPlayer | null>(null);

  // Game state
  const [currentGameSetIndex, setCurrentGameSetIndex] = useState(0);
  const [shuffledOptions, setShuffledOptions] = useState<string[]>([]);

  // ADDED: State to lock interactions globally
  const [isInteractionLocked, setIsInteractionLocked] =
    useState<boolean>(false);

  // Reference to target drop circle
  const dropCircleRef = useRef<ViewInstance>(null);

  // The card answers are dropped on, and its rectangle on screen
  const destinationContainerRef = useRef<ViewInstance>(null);
  const [destinationArea, setDestinationArea] = useState<Position | null>(null);

  // Function to shuffle array
  const shuffleArray = useCallback((array: string[]) => {
    const newArray = [...array];
    for (let i = newArray.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [newArray[i], newArray[j]] = [newArray[j], newArray[i]];
    }
    return newArray;
  }, []);

  // Measures the card on screen for the drop check. The same measure call,
  // delay and single retry as measureDestinationArea in
  // audio-multiple-choice-component.
  const measureDestinationArea = useCallback((): void => {
    const measure = (isRetry: boolean) => {
      destinationContainerRef.current?.measure(
        (_x, _y, width, height, pageX, pageY) => {
          if (width > 0 && height > 0 && pageX > 0 && pageY > 0) {
            setDestinationArea({ x: pageX, y: pageY, width, height });
          } else if (!isRetry) {
            setTimeout(() => measure(true), 200);
          }
        },
      );
    };
    setTimeout(() => measure(false), 100);
  }, []);

  // Function to get the absolute position of the target drop circle
  const measureDropCircle = useCallback((): void => {
    console.log("Attempting to measure drop circle");

    // Give a little more time for layout to complete
    setTimeout(() => {
      if (dropCircleRef.current) {
        dropCircleRef.current.measure((x, y, width, height, pageX, pageY) => {
          console.log("Drop circle measured at:", {
            x,
            y,
            width,
            height,
            pageX,
            pageY,
          });

          if (width > 0 && height > 0 && pageX > 0 && pageY > 0) {
            // Store the position with explicit values to avoid undefined issues
            setTargetPosition({
              x: pageX,
              y: pageY,
              width: width || BUTTON_SIZE,
              height: height || BUTTON_SIZE,
            });
          } else {
            // Retry if measurement failed
            console.log("Measurement failed, retrying...");
            setTimeout(measureDropCircle, 200);
          }
        });
      }
    }, 100);
  }, []);

  // Starts round `index`: sets the round, its newly shuffled answers and a
  // clean state all at once, so React shows them in one render. The answers
  // then mount once, in their final places, and nothing from the last round
  // (a green or grey answer) shows for a moment. When these were set a
  // render and a timer apart, a busy phone could let an answer measure its
  // home before the reshuffle moved it, and a correct drop then landed
  // beside the circle.
  const startRound = useCallback(
    (index: number): void => {
      // Stop the last round's sound
      if (currentSound.current) {
        releasePlayer(currentSound.current);
        currentSound.current = null;
      }

      setCurrentGameSetIndex(index);
      setShuffledOptions(shuffleArray([...generatedGameSets[index].options]));
      setPlayingButtonId(null);
      setIsCardActive(false);
      setDisabledButtons([]);
      setPlacedButtonId(null);
      setIsCorrectAnswer(null);
      setIsInteractionLocked(false);

      // The circle moves with the width of the new word beside it, so
      // measure it again once the round is laid out
      setTimeout(measureDropCircle, 300);
    },
    [measureDropCircle, shuffleArray],
  );

  // The first round starts when the screen opens
  useEffect(() => {
    startRound(0);
  }, [startRound]);

  // Current game data
  const currentGameSet = generatedGameSets[currentGameSetIndex];
  const CORRECT_BUTTON_ID: string = currentGameSet.correctAnswer;
  const Svg = requireImageForWord(CORRECT_BUTTON_ID);

  // Available audio buttons using shuffled options
  const availableButtons: ButtonItem[] = shuffledOptions.map((word: string) => {
    return { id: word, word: word };
  });

  // Function to play audio - simplified for reliability
  const playAudio = useCallback(
    async (audioFile: any, buttonId: string): Promise<void> => {
      console.log("Playing audio for button:", buttonId);

      // Let go of this component's previous clip before stopping it, so its
      // onStop below leaves the ring alone. Otherwise a restart (the same
      // button tapped again) turns the ring off for a moment.
      const previousSound = currentSound.current;
      currentSound.current = null;

      // Stop any currently playing audio globally
      await audioStoreActions.stopAllAudio();

      // Stop any currently playing audio from this component
      if (previousSound) {
        try {
          releasePlayer(previousSound);
        } catch (e) {
          // Ignore error cleaning up previous sound
        }
      }
      // Explicitly clear playingButtonId before setting new one
      setPlayingButtonId(null);

      // Set this button as the playing one
      setPlayingButtonId(buttonId);

      try {
        const sound = createAudioPlayer(audioFile);
        sound.play();

        // Store the current sound
        currentSound.current = sound;

        // Create a variable to track if this specific sound instance has been handled
        let isHandled = false;

        // Listen for playback status updates
        sound.addListener("playbackStatusUpdate", (status) => {
          if (isHandled) return;

          if (!status.isLoaded) return;

          if (status.didJustFinish) {
            console.log(`Audio finished for button ${buttonId}`);
            isHandled = true;

            // Force update the playing button ID state
            setPlayingButtonId((prevId) => {
              if (prevId === buttonId) {
                console.log(
                  `Clearing playing button ID from ${prevId} to null`,
                );
                return null;
              }
              return prevId;
            });

            // Clear from global audio store
            audioStoreActions.clearCurrentSound();

            // Unload the sound
            try {
              releasePlayer(sound);
            } catch (e) {
              // Ignore error
            }
            if (currentSound.current === sound) {
              currentSound.current = null;
            }
          }
        });

        // Register with global audio store; clear the ring at once if another sound stops this one
        audioStoreActions.registerSound(sound, () => {
          if (isHandled) return;
          isHandled = true;

          // A clip playAudio has let go of no longer owns the ring
          if (currentSound.current !== sound) return;
          currentSound.current = null;
          setPlayingButtonId((prevId) => (prevId === buttonId ? null : prevId));
        });

        // Add a safety timeout
        const timeoutId = setTimeout(() => {
          if (isHandled) return;

          isHandled = true;
          console.log(`Safety timeout reached for button ${buttonId}`);

          setPlayingButtonId((prevId) => {
            if (prevId === buttonId) {
              console.log(
                `Clearing playing button ID from ${prevId} to null (timeout)`,
              );
              return null;
            }
            return prevId;
          });

          audioStoreActions.clearCurrentSound();

          try {
            try {
              releasePlayer(sound);
            } catch (e) {
              // Ignore error
            }
            if (currentSound.current === sound) {
              currentSound.current = null;
            }
          } catch (e) {
            console.error("Error cleaning up sound in timeout:", e);
          }
        }, 5000);

        // Set up cleanup but don't return it directly
        // This fixes the "Type '() => void' is not assignable to type 'void'" error
        setTimeout(() => {
          clearTimeout(timeoutId);
        }, 6000);
      } catch (error) {
        console.error("Error playing audio:", error);
        setPlayingButtonId(null);
      }
    },
    [],
  );

  // Clean up sound when component unmounts
  useEffect(() => {
    return () => {
      if (currentSound.current) {
        try {
          releasePlayer(currentSound.current);
        } catch (e) {
          // Ignore error
        }
        currentSound.current = null;
      }
    };
  }, []);

  // Measure the drop circle and the card when the component mounts
  useEffect(() => {
    // Use setTimeout to ensure the layout is complete before measuring
    const timerId = setTimeout(() => {
      measureDropCircle();
      measureDestinationArea();
    }, 500);

    return () => clearTimeout(timerId);
  }, [measureDropCircle, measureDestinationArea]);

  // Handle drag end for buttons
  const handleDragEnd = useCallback(
    (
      position: Position,
      buttonId: string,
      isInTarget: boolean,
      CORRECT_BUTTON_ID: string,
    ): void => {
      setIsCardActive(false);

      if (isInTarget) {
        setIsInteractionLocked(true); // Lock interaction when a button enters the target
        setPlacedButtonId(buttonId);
        const isCorrect = buttonId === CORRECT_BUTTON_ID;
        setIsCorrectAnswer(isCorrect);

        // If answer is correct, set a timeout to advance to next game
        if (isCorrect) {
          // Slight delay to show the correct feedback
          setTimeout(() => {
            // Move to next game set, loop back to beginning if at end
            startRound((currentGameSetIndex + 1) % generatedGameSets.length);
          }, 1500); // Wait 1.5 seconds before advancing
        }
        // If incorrect, interaction remains locked. DraggableButton's useEffect will call
        // this function again with isInTarget=false, which will handle unlocking.
      } else {
        // This block is for:
        // 1. A button dragged and dropped *outside* the target.
        // 2. A button being reset from the target (e.g., after incorrect feedback).

        if (placedButtonId === buttonId) {
          // This specific button was the one in the target and is now being reset.
          setPlacedButtonId(null);
          setIsCorrectAnswer(null);
          setIsInteractionLocked(false); // Unlock interactions as processing for this button is done.
        }
        // If a button is just dragged around and dropped outside,
        // and it wasn't the 'placedButtonId', we DON'T change isInteractionLocked,
        // as another button might still be in the target and being processed.
      }
    },
    [placedButtonId, currentGameSetIndex, startRound],
  );

  const { isLowercase } = useLetterCase();

  return (
    <GestureHandlerRootView style={styles.container}>
      {/* Flashcard */}
      <View style={styles.flashcardContainer}>
        <View
          ref={destinationContainerRef}
          style={[styles.flashcard, isCardActive && styles.flashcardActive]}
          // onLayout={() => setTimeout(measureDropCircle, 100)}
          onLayout={() => {
            console.log("Flashcard layout complete");
            // Delay measurement to ensure child components are laid out
            setTimeout(measureDropCircle, 100);
            // The card moved or changed size, so its drop area did too
            measureDestinationArea();
          }}
        >
          <View style={styles.imageContainer}>
            <Svg
              style={styles.image}
              height="60%"
              width="60%"
              preserveAspectRatio="xMidYMid meet"
            />

            {/* Native Button */}
            <View
              style={[
                styles.nativeButtonOverlay,
                isCardActive && styles.iconButtonActive,
              ]}
            />
            <View style={[styles.iconButton, { top: 0, right: 0 }]}>
              <AnimatedAudioButton
                audioSource={requireNativeAudioForWord(CORRECT_BUTTON_ID)}
                width={50}
                height={50}
              >
                <NativeButton {...NATIVE_BUTTON_COLOR} />
              </AnimatedAudioButton>
            </View>
          </View>

          {/* A row with Text and Drop Target Next to each other */}
          <View style={styles.row}>
            <Text style={styles.text}>
              {/* use Capitalization based on isLowercase */}
              {isLowercase
                ? CORRECT_BUTTON_ID.toLowerCase()
                : CORRECT_BUTTON_ID.toUpperCase()}
            </Text>
            {/* Drop target */}
            <View style={styles.dropCircleContainer}>
              <View ref={dropCircleRef} style={styles.emptyDropCircle} />
            </View>
          </View>
        </View>
      </View>
      {/* Button Pool */}
      {/* TODO: Make only top border dashed: https://github.com/facebook/react-native/issues/7838 */}
      <View style={styles.buttonPool}>
        {availableButtons.map((item: ButtonItem, index: number) => (
          <DraggableButton
            // The round is part of the key, and the next round always has
            // another index, so every answer mounts fresh each round and
            // measures its home in its new place. With the word alone as the
            // key, a word from the last round would keep its old home.
            key={`${item.id}-${currentGameSetIndex}`}
            item={item}
            onAudioPlay={() =>
              playAudio(requireEnglishAudioForWord(item.word), item.id)
            }
            onDragStart={() => setIsCardActive(true)}
            onDragEnd={(pos, isInTarget) =>
              handleDragEnd(pos, item.id, isInTarget, CORRECT_BUTTON_ID)
            }
            buttonColor={BUTTON_COLORS[index % BUTTON_COLORS.length]}
            targetPosition={targetPosition}
            destinationArea={destinationArea}
            isPlaced={placedButtonId === item.id}
            isCorrect={placedButtonId === item.id ? isCorrectAnswer : null}
            disabled={disabledButtons.includes(item.id)}
            isLockedByGame={isInteractionLocked}
            isPlaying={playingButtonId === item.id}
            onMarkDisabled={(buttonId: string) =>
              setDisabledButtons((prev) => [...prev, buttonId])
            }
          />
        ))}
      </View>
    </GestureHandlerRootView>
  );
};

// Update the Screen component styles
const Screen = () => {
  const {
    playGuideAudio,
    stopGuideAudio,
    isPlaying: isPlayingGuidanceAudio,
  } = useGuideAudio({
    screenName: "audio-multiple-choice-tab",
    module: "blending-module",
  });

  const screenStyles = StyleSheet.create({
    content: {
      flex: 1,
      display: "flex",
      flexDirection: "column",
      justifyContent: "space-between", // Space between header, game, bottom tab bar
    },
  });

  return (
    <SafeAreaView
      style={globalStyles.safeAreaView}
      edges={["top", "left", "right"]}
    >
      <View style={screenStyles.content}>
        <GuidanceAudioHeader
          title="Sound"
          isPlaying={isPlayingGuidanceAudio}
          onPressGuide={playGuideAudio}
          onStopGuide={stopGuideAudio}
          showLetterCaseSwitch={true}
        />
        <DraggableAudioGame />
      </View>
    </SafeAreaView>
  );
};

export default Screen;
