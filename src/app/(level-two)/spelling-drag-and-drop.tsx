import { useIsFocused } from "expo-router";
import type { RefObject } from "react";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { ViewInstance } from "react-native";
import { Animated, Dimensions, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { ALPHABET_AUDIO_SOURCES } from "@/assets/alphabet/alphabet_sounds";
import {
  requireEnglishAudioForWord,
  THREE_LETTER_BLENDING_WORD_LIST_BY_LEVEL,
} from "@/assets/blending";
import { BLENDING_IMAGE_SOURCES } from "@/assets/blending/image-sources";
import { APP_COLORS, SECTION_COLORS } from "@/constants/routes";
import { useGuideAudio } from "@/core/hooks/useGuideAudio";
import type {
  DestinationComponentType,
  GameSet,
} from "@/ui/components/audio-multiple-choice-component";
import SpellingMultipleChoice from "@/ui/components/spelling-multiple-choice-component";
import GuidanceAudioHeader from "@/ui/core/headers/guidance-audio";
import { useLetterCase } from "@/ui/core/headers/letter-case-context";
import { AnimatedAudioButton } from "@/ui/icons/animated-audio-button-wrapper";
import type { ButtonColorProps } from "@/ui/icons/circular/color-scheme";
import { EarButton } from "@/ui/icons/circular/ear-button";
import { globalStyles } from "@/ui/styles";

import { sectionColor } from "./_layout";

const screenHeight = Dimensions.get("window").height;
const SMALL_SCREEN_THRESHOLD = 750; // Consistent threshold
const IS_SMALL_SCREEN = screenHeight < SMALL_SCREEN_THRESHOLD;

const DESTINATION_BUTTON_SIZE = IS_SMALL_SCREEN ? 60 : 80;
const DESTINATION_LETTER_FONT_SIZE = IS_SMALL_SCREEN ? 40 : 55;
const DESTINATION_LETTER_LINE_HEIGHT = IS_SMALL_SCREEN ? 45 : 62;

// Define SOURCE_WORDS outside or ensure it's stable if defined inside.
const SOURCE_WORDS = THREE_LETTER_BLENDING_WORD_LIST_BY_LEVEL.LEVEL_1;

// After a word's last letter is placed, the finished word stays on screen, then
// the card flips over to the word's picture before the next word. Tune it here.
const WORD_REVEAL_TIMING = {
  // How long the finished word stays on screen after its last letter is dropped
  wordCompleteHoldMs: 2500,
  // How long the card takes to flip over (the same as WordChoiceScreen's flip)
  flipMs: 800,
  // How long the word's picture stays before the next word appears
  wordImageHoldMs: 1500,
};

// "spelling": letters can be dragged in. "holdingWord": the finished word is on
// show. "showingPicture": the card flips to the word's picture and stays there.
type RevealPhase = "spelling" | "holdingWord" | "showingPicture";

const styles = StyleSheet.create({
  // Holds both faces of the card in the same box, so the card can flip in place
  cardFlipContainer: {
    flex: 1,
  },
  // The last dropped letter is a button of the letter pool, drawn over the card.
  // While the card flips, the card draws all three letters itself and covers
  // that button, so the letter turns with the card instead of floating on top.
  cardFlipContainerAbovePool: {
    zIndex: 1,
    backgroundColor: APP_COLORS.backgroundgrey,
  },
  cardFace: {
    flex: 1,
  },
  card: {
    flex: 1,
    flexDirection: "column",
    alignContent: "center",
    justifyContent: "center",
    margin: 20,
    marginBottom: 32,
    padding: IS_SMALL_SCREEN ? 16 : 24,
    gap: IS_SMALL_SCREEN ? 16 : 24,
    height: IS_SMALL_SCREEN ? 160 : 200,
    backgroundColor: APP_COLORS.offwhite,
    borderColor: sectionColor.primary,
    borderWidth: 2,
    borderRadius: 12,
  },
  cardActive: {
    backgroundColor: sectionColor.light,
  },
  pictureCard: {
    alignItems: "center",
  },
  earButtonWrapper: {
    width: IS_SMALL_SCREEN ? 100 : 120,
    height: IS_SMALL_SCREEN ? 100 : 120,
    alignSelf: "center",
  },
  buttonRow: {
    flexDirection: "row",
    alignSelf: "center",
  },
  smallbuttonWrapper: {},
  smallEarButton: {
    width: DESTINATION_BUTTON_SIZE,
    height: DESTINATION_BUTTON_SIZE,
    borderColor: "#D4D4D8",
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: DESTINATION_BUTTON_SIZE / 2,
  },
  dropSmallEarButton: {
    width: DESTINATION_BUTTON_SIZE,
    height: DESTINATION_BUTTON_SIZE,
    borderColor: sectionColor.primary,
    borderWidth: 2,
    borderStyle: "dashed",
    borderRadius: DESTINATION_BUTTON_SIZE / 2,
  },
  letterCircle: {
    width: DESTINATION_BUTTON_SIZE,
    height: DESTINATION_BUTTON_SIZE,
    borderRadius: DESTINATION_BUTTON_SIZE / 2,
    backgroundColor: APP_COLORS.green,
    alignContent: "center",
    justifyContent: "center",
  },
  letterStyle: {
    fontFamily: "Thomas",
    fontSize: DESTINATION_LETTER_FONT_SIZE,
    lineHeight: DESTINATION_LETTER_LINE_HEIGHT,
    textAlign: "center",
    color: APP_COLORS.offblack,
  },
});

// The same flip as WordChoiceScreen (useWordGame): both faces turn 180° and
// swap visibility halfway, when the card is edge-on
const createCardFlipStyles = (flipProgress: Animated.Value) => ({
  front: {
    opacity: flipProgress.interpolate({
      inputRange: [0, 90, 180],
      outputRange: [1, 0, 0],
    }),
    transform: [
      {
        rotateY: flipProgress.interpolate({
          inputRange: [0, 180],
          outputRange: ["0deg", "180deg"],
        }),
      },
    ],
  },
  back: {
    opacity: flipProgress.interpolate({
      inputRange: [0, 90, 180],
      outputRange: [0, 0, 1],
    }),
    transform: [
      {
        rotateY: flipProgress.interpolate({
          inputRange: [0, 180],
          outputRange: ["180deg", "360deg"],
        }),
      },
    ],
  },
});

interface DestinationCardFactoryProps {
  word: string;
  index: number;
  // The card locks once the word is finished and flips to show its picture
  reveal: {
    phase: RevealPhase;
    flipStyles: ReturnType<typeof createCardFlipStyles>;
  };
}

type DestinationFunction<T> = (
  props: T,
) => (
  isCardActive: boolean,
) => [
  DestinationComponentType,
  RefObject<ViewInstance | null>,
  RefObject<ViewInstance | null>,
];

const buttonColorProps: ButtonColorProps = {
  primaryColor: SECTION_COLORS.blending.primary,
  secondaryColor: SECTION_COLORS.blending.light,
  offwhiteColor: APP_COLORS.offwhite,
  offblackColor: APP_COLORS.offblack,
  backgroundColor: APP_COLORS.backgroundgrey,
};

const smallButtonColorProps: ButtonColorProps = {
  primaryColor: APP_COLORS.backgroundgrey,
  secondaryColor: APP_COLORS.backgroundgrey,
  offwhiteColor: APP_COLORS.backgroundgrey,
  offblackColor: "#D4D4D8",
  backgroundColor: APP_COLORS.backgroundgrey,
};

const activeSmallButtonColorProps: ButtonColorProps = {
  primaryColor: sectionColor.light,
  secondaryColor: APP_COLORS.backgroundgrey,
  offwhiteColor: APP_COLORS.backgroundgrey,
  offblackColor: sectionColor.primary,
  backgroundColor: APP_COLORS.backgroundgrey,
};

const Screen = () => {
  // Create persistent refs for each button and the container
  const firstButtonRef = useRef<ViewInstance>(null);
  const secondButtonRef = useRef<ViewInstance>(null);
  const thirdButtonRef = useRef<ViewInstance>(null);
  const destinationContainerRef = useRef<ViewInstance>(null);

  const shuffle = useCallback((array: string[]) => {
    // Return a new shuffled array
    return [...array].sort(() => Math.random() - 0.5);
  }, []);

  const [wordQueue, setWordQueue] = useState<string[]>(() =>
    shuffle(SOURCE_WORDS),
  );
  const [currentWord, setCurrentWord] = useState<string>(
    () => wordQueue[0] || "",
  );
  const [letterIndex, setLetterIndex] = useState(0);
  const [revealPhase, setRevealPhase] = useState<RevealPhase>("spelling");

  useEffect(() => {
    // This effect ensures currentWord is updated if wordQueue changes and was empty then populated.
    // Or if the first word of the queue changes for any other reason.
    if (wordQueue.length > 0 && currentWord !== wordQueue[0]) {
      setCurrentWord(wordQueue[0]);
      setLetterIndex(0); // Reset letter index for the new word
    } else if (wordQueue.length === 0 && currentWord !== "") {
      // Handle case where queue becomes empty (e.g. if SOURCE_WORDS was empty)
      setCurrentWord("");
      setLetterIndex(0);
    }
  }, [wordQueue, currentWord]);

  const maxIndex = 3; // Assuming all words are 3 letters long based on THREE_LETTER_...
  const isLastLetter = letterIndex + 1 >= maxIndex;

  const goToNextWord = useCallback(() => {
    setRevealPhase("spelling");
    setLetterIndex(0);
    setWordQueue((prevQueue) => {
      let newQueue = prevQueue.slice(1);
      if (newQueue.length === 0) {
        newQueue = shuffle(SOURCE_WORDS);
      }
      // The useEffect above will handle setting currentWord from newQueue[0]
      return newQueue;
    });
  }, [shuffle]); // SOURCE_WORDS is stable, shuffle is memoized

  const onCorrectAnswer = useCallback(() => {
    if (isLastLetter) {
      // Word completed: the reveal effect below holds it, shows its picture,
      // then moves on to the next word
      setRevealPhase("holdingWord");
    } else {
      // Advance letter in current word
      setLetterIndex((prevLetterIndex) => prevLetterIndex + 1);
    }
  }, [isLastLetter]);

  // Tabs stay mounted in the background, so the reveal watches for focus itself
  const isFocused = useIsFocused();
  const wordPicture = BLENDING_IMAGE_SOURCES[currentWord]?.file;
  // Goes from 0 to 180 as the card turns from the word to its picture
  const flipProgress = useRef(new Animated.Value(0)).current;
  const flipStyles = useMemo(
    () => createCardFlipStyles(flipProgress),
    [flipProgress],
  );

  // Runs the reveal one phase at a time. The cleanup cancels the phase's timer
  // and flip, so nothing fires after unmount or once the phase has moved on.
  useEffect(() => {
    if (revealPhase === "spelling") {
      return;
    }

    // The learner switched tab mid-reveal: skip to the next word now, so nothing
    // runs in the background and they come back to a fresh word
    if (!isFocused) {
      goToNextWord();
      return;
    }

    if (revealPhase === "holdingWord") {
      const holdTimer = setTimeout(() => {
        if (!wordPicture) {
          if (__DEV__) {
            console.warn(
              `[Spelling] No picture for "${currentWord}" in BLENDING_IMAGE_SOURCES, skipping the flip`,
            );
          }
          goToNextWord();
          return;
        }
        // The flip styles only apply while the picture shows, so this reset is never seen
        flipProgress.setValue(0);
        setRevealPhase("showingPicture");
      }, WORD_REVEAL_TIMING.wordCompleteHoldMs);
      return () => clearTimeout(holdTimer);
    }

    // "showingPicture": flip to the picture, leave it up, then the next word
    const flip = Animated.timing(flipProgress, {
      toValue: 180,
      duration: WORD_REVEAL_TIMING.flipMs,
      useNativeDriver: true,
    });
    flip.start();
    const nextWordTimer = setTimeout(
      goToNextWord,
      WORD_REVEAL_TIMING.flipMs + WORD_REVEAL_TIMING.wordImageHoldMs,
    );
    return () => {
      flip.stop();
      clearTimeout(nextWordTimer);
    };
  }, [
    revealPhase,
    isFocused,
    wordPicture,
    currentWord,
    goToNextWord,
    flipProgress,
  ]);

  // Keep the original structure but use useCallback for stability
  const createSpellingDestinationComponent = useCallback<
    DestinationFunction<DestinationCardFactoryProps>
  >(({ word: propWord, index, reveal }: DestinationCardFactoryProps) => {
    // This returns the hook that SpellingMultipleChoice calls on every render
    return function useSpellingDestination(
      isCardActive: boolean,
    ): [
      DestinationComponentType,
      RefObject<ViewInstance | null>,
      RefObject<ViewInstance | null>,
    ] {
      const isWordFinished = reveal.phase !== "spelling";
      const isShowingPicture = reveal.phase === "showingPicture";
      const WordPicture = BLENDING_IMAGE_SOURCES[propWord]?.file;

      // Memoised so the card keeps its identity between renders. A new
      // component on every render would remount the card and its audio
      // buttons, and a button releases its sound when it unmounts, so the
      // word would be cut off as soon as a letter's sound stops. It changes
      // only when the card's state does: active, word finished, picture shown.
      const DestinationCard = useCallback(
        function DestinationCard() {
          const { isLowercase } = useLetterCase();
          const wordCard = (
            <View
              style={[styles.card, isCardActive && styles.cardActive]}
              ref={destinationContainerRef}
            >
              <View style={styles.earButtonWrapper}>
                <AnimatedAudioButton
                  audioSource={requireEnglishAudioForWord(propWord)}
                  width={IS_SMALL_SCREEN ? 100 : 120}
                  height={IS_SMALL_SCREEN ? 100 : 120}
                >
                  <EarButton {...buttonColorProps} />
                </AnimatedAudioButton>
              </View>
              <View style={styles.buttonRow}>
                {/* FIRST BUTTON - Always use firstButtonRef */}
                <View
                  style={[
                    index === 0 && styles.dropSmallEarButton,
                    index > 0 && styles.smallbuttonWrapper,
                  ]}
                  ref={firstButtonRef}
                >
                  <AnimatedAudioButton
                    audioSource={
                      ALPHABET_AUDIO_SOURCES[(propWord as string)[0]]?.sound
                    }
                    width={DESTINATION_BUTTON_SIZE}
                    height={DESTINATION_BUTTON_SIZE}
                  >
                    {index > 0 ? (
                      <View style={styles.letterCircle}>
                        <Text style={styles.letterStyle}>
                          {isLowercase
                            ? (propWord as string)[0].toLowerCase()
                            : (propWord as string)[0].toUpperCase()}
                        </Text>
                      </View>
                    ) : (
                      <EarButton
                        {...(index === 0
                          ? activeSmallButtonColorProps
                          : smallButtonColorProps)}
                      />
                    )}
                  </AnimatedAudioButton>
                </View>
                {/* SECOND BUTTON - Always use secondButtonRef */}
                <View
                  style={[
                    index === 1 && styles.dropSmallEarButton,
                    index < 1 && styles.smallEarButton,
                    index > 1 && styles.smallbuttonWrapper,
                  ]}
                  ref={secondButtonRef}
                >
                  <AnimatedAudioButton
                    audioSource={
                      ALPHABET_AUDIO_SOURCES[(propWord as string)[1]]?.sound
                    }
                    width={DESTINATION_BUTTON_SIZE}
                    height={DESTINATION_BUTTON_SIZE}
                  >
                    {index > 1 ? (
                      <View style={styles.letterCircle}>
                        <Text style={styles.letterStyle}>
                          {isLowercase
                            ? (propWord as string)[1].toLowerCase()
                            : (propWord as string)[1].toUpperCase()}
                        </Text>
                      </View>
                    ) : (
                      <EarButton
                        {...(index === 1
                          ? activeSmallButtonColorProps
                          : smallButtonColorProps)}
                      />
                    )}
                  </AnimatedAudioButton>
                </View>
                {/* THIRD BUTTON - Always use thirdButtonRef */}
                <View
                  style={[
                    index === 2 && styles.dropSmallEarButton,
                    index < 2 && styles.smallEarButton,
                    index > 2 && styles.smallbuttonWrapper,
                  ]}
                  ref={thirdButtonRef}
                >
                  <AnimatedAudioButton
                    audioSource={
                      ALPHABET_AUDIO_SOURCES[(propWord as string)[2]]?.sound
                    }
                    width={DESTINATION_BUTTON_SIZE}
                    height={DESTINATION_BUTTON_SIZE}
                  >
                    {index > 2 ? (
                      <View style={styles.letterCircle}>
                        <Text style={styles.letterStyle}>
                          {isLowercase
                            ? (propWord as string)[2].toLowerCase()
                            : (propWord as string)[2].toUpperCase()}
                        </Text>
                      </View>
                    ) : (
                      <EarButton
                        {...(index === 2
                          ? activeSmallButtonColorProps
                          : smallButtonColorProps)}
                      />
                    )}
                  </AnimatedAudioButton>
                </View>
              </View>
            </View>
          );

          return (
            <View
              style={[
                styles.cardFlipContainer,
                isShowingPicture && styles.cardFlipContainerAbovePool,
              ]}
            >
              {/* Front: the word. Once it's finished, its buttons are locked so
                no new audio starts during the hold and the reveal. */}
              <Animated.View
                style={[
                  styles.cardFace,
                  isShowingPicture ? reveal.flipStyles.front : undefined,
                ]}
                pointerEvents={isWordFinished ? "none" : "auto"}
              >
                {wordCard}
              </Animated.View>
              {/* Back: the word's picture, mounted only for the reveal */}
              {isShowingPicture && WordPicture && (
                <Animated.View
                  style={[StyleSheet.absoluteFill, reveal.flipStyles.back]}
                  pointerEvents="none"
                >
                  <View style={[styles.card, styles.pictureCard]}>
                    <WordPicture width="100%" height="100%" />
                  </View>
                </Animated.View>
              )}
            </View>
          );
        },
        [isCardActive, isWordFinished, isShowingPicture, WordPicture],
      );

      // Select the appropriate ref to return based on the current index
      let activeDropRef: RefObject<ViewInstance | null>;
      if (index === 0) {
        activeDropRef = firstButtonRef;
      } else if (index === 1) {
        activeDropRef = secondButtonRef;
      } else {
        activeDropRef = thirdButtonRef;
      }

      return [DestinationCard, activeDropRef, destinationContainerRef];
    };
  }, []);

  // Helper function to render the appropriate content based on dialogueCounter
  // Use useMemo to only recalculate when dependencies change
  const spellingContent = useMemo(() => {
    if (!currentWord) {
      // Handle cases where currentWord might be temporarily empty
      return null; // Or some loading/empty state
    }
    // Create destination component with current word and letter index
    const DestinationComponent = createSpellingDestinationComponent({
      word: currentWord,
      // While the card flips, it shows every letter of the word itself
      index: revealPhase === "showingPicture" ? maxIndex : letterIndex,
      reveal: { phase: revealPhase, flipStyles },
    });

    // Get the current letter that should be the correct answer
    const currentLetter = currentWord[letterIndex];

    const gameSet: GameSet = {
      correctAnswerId: currentLetter,
      options: [
        { id: "p", audioFile: ALPHABET_AUDIO_SOURCES.p.sound },
        { id: "a", audioFile: ALPHABET_AUDIO_SOURCES.a.sound },
        { id: "n", audioFile: ALPHABET_AUDIO_SOURCES.n.sound },
        { id: "i", audioFile: ALPHABET_AUDIO_SOURCES.i.sound },
        { id: "t", audioFile: ALPHABET_AUDIO_SOURCES.t.sound },
      ],
    };

    // Create a unique key combining word and letter index
    const componentKey = `${currentWord}-${letterIndex}`;

    return (
      <SpellingMultipleChoice
        key={componentKey} // Add this key prop
        useDestinationComponent={DestinationComponent}
        gameSet={gameSet}
        onCorrectAnswer={onCorrectAnswer}
        // The last letter hands over at once: the reveal runs its own hold
        correctAnswerDelayMs={isLastLetter ? 0 : undefined}
        // A letter sound still playing at the last drop runs on through the
        // hold, so the word doesn't end on a cut-off sound. It stops as the
        // card flips, so the sound doesn't play over the picture.
        shouldStopSound={revealPhase === "showingPicture"}
        sectionColorTheme={sectionColor}
      />
    );
  }, [
    currentWord,
    letterIndex,
    isLastLetter,
    revealPhase,
    flipStyles,
    onCorrectAnswer,
    createSpellingDestinationComponent,
  ]);

  const {
    playGuideAudio,
    stopGuideAudio,
    isPlaying: isPlayingGuidanceAudio,
  } = useGuideAudio({
    screenName: "spelling-tab",
    module: "blending-module",
  });

  return (
    <SafeAreaView
      style={globalStyles.safeAreaView}
      edges={["top", "right", "left"]}
    >
      <GuidanceAudioHeader
        title="Spelling Game"
        isPlaying={isPlayingGuidanceAudio}
        onPressGuide={playGuideAudio}
        onStopGuide={stopGuideAudio}
        showLetterCaseSwitch={true}
      />
      {spellingContent}
    </SafeAreaView>
  );
};

export default Screen;
