/* eslint-disable unused-imports/no-unused-vars */
// TODO: Resolve eventually:
// 117:5   error  'resumeSound' is assigned a value but never used. Allowed unused vars must match /^_/u                            unused-imports/no-unused-vars
// 120:16  error  'isAudioPlaying' is assigned a value but never used. Allowed unused vars must match /^_/u                         unused-imports/no-unused-vars

import welcome from "assets/videos/welcome";
import { BlurView } from "expo-blur";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { router, useIsFocused } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { Slider } from "react-native-awesome-slider";
import { useSharedValue } from "react-native-reanimated";

import { APP_COLORS } from "@/constants/routes";
import useSound from "@/core/hooks/useSoundExtended";
import VideoPlayer from "@/ui/components/video-player";
import { GuardedPressable } from "@/ui/core/guarded-pressable";
import type { ButtonColorProps } from "@/ui/icons/circular/color-scheme";
import { HomeButton } from "@/ui/icons/circular/home-button";
import { PlayButton } from "@/ui/icons/circular/play-button";

import { globalStyles } from "../styles";

// TODO: Refactor `defaultButtonColorProps` into a separate constants or theme file.
// This will improve maintainability by centralizing color definitions and reducing redundancy.
const defaultButtonColorProps: ButtonColorProps = {
  primaryColor: APP_COLORS.green,
  secondaryColor: APP_COLORS.lightgreen,
  offwhiteColor: APP_COLORS.offwhite,
  offblackColor: APP_COLORS.offblack,
  backgroundColor: APP_COLORS.backgroundgrey,
};

interface VideoPlayerRef {
  play: () => void;
  pause: () => void;
  restart: () => void;
}

interface AnimationSegment {
  audio: any;
  svgatorDictKey: string;
  animationDuration: number;
}
interface SvgatorDictionary {
  [key: string]: string;
}

export interface AnimationCollection {
  svgatorDict: SvgatorDictionary;
  segments: AnimationSegment[];
}

const defaultAnimationCollection: AnimationCollection = {
  svgatorDict: welcome,
  segments: [
    {
      audio: require("assets/multilingual-audio/english/videos/welcome/welcome_partA.mp3"),
      svgatorDictKey: "welcome_screen_1",
      animationDuration: 0,
    },
    {
      audio: require("assets/multilingual-audio/english/videos/welcome/welcome_partB.mp3"),
      svgatorDictKey: "welcome_screen_2",
      animationDuration: 0,
    },
    {
      audio: require("assets/multilingual-audio/english/videos/welcome/welcome_partC.mp3"),
      svgatorDictKey: "welcome_screen_3",
      animationDuration: 6000,
    },
    {
      audio: require("assets/multilingual-audio/english/videos/welcome/welcome_partD.mp3"),
      svgatorDictKey: "welcome_screen_4",
      animationDuration: 0,
    },
  ],
};

const InteractiveVideoPlayer = ({
  animationCollection = defaultAnimationCollection,
  buttonColorProps = defaultButtonColorProps,
}: {
  animationCollection?: AnimationCollection;
  buttonColorProps?: ButtonColorProps;
}) => {
  const navigateToHome = () => {
    stopSound(); // Stop audio explicitly before navigation
    router.dismissTo({
      pathname: "/",
    });
  };

  const homeColorProps: ButtonColorProps = {
    primaryColor: APP_COLORS.green,
    secondaryColor: APP_COLORS.lightgreen,
    offwhiteColor: APP_COLORS.offwhite,
    offblackColor: APP_COLORS.offblack,
    backgroundColor: APP_COLORS.backgroundgrey,
  };

  // Player state management
  const [currentSegmentIndex, setCurrentSegmentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  // Derived rather than set in an effect, so the player gets the new slide in
  // the same render as the index change, before the new segment starts
  const svgContent: string | undefined =
    animationCollection.svgatorDict[
      animationCollection.segments[currentSegmentIndex].svgatorDictKey
    ];

  // State for video container dimensions
  const [videoContainerLayout, setVideoContainerLayout] = useState<{
    width: number;
    height: number;
  } | null>(null);

  // Completion tracking
  const [audioCompleted, setAudioCompleted] = useState(false);
  const [animationCompleted, setAnimationCompleted] = useState(false);
  const nextSegmentTimerRef = useRef<number | null>(null);

  // Animation for the overlay
  const overlayOpacityValue = useRef(new Animated.Value(1)).current;
  const overlayOpacity = overlayOpacityValue;

  // Player reference for play/pause control
  const playerRef = useRef<VideoPlayerRef>(null);

  // Audio management using the useSound hook
  // @ts-ignore
  const {
    playSound,
    stopSound,
    pauseSound,
    // @ts-ignore - unused var
    resumeSound,
    cleanup,
    // @ts-ignore -
    isPlaying: isAudioPlaying,
  } = useSound();

  // Add a timer reference to track animation completion
  const animationTimerRef = useRef<number | null>(null);

  // Add this at the top of your component
  const isMountedRef = useRef(true);

  // Add this useEffect right after your component is defined
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  // Bumped each time a segment starts and on pause, so a timer or audio
  // callback from an earlier run can't mark the current run complete
  const runTokenRef = useRef(0);

  // Set by the auto-advance so effect 2 starts the segment at this index
  const autoStartIndexRef = useRef<number | null>(null);

  const clearTimers = useCallback(() => {
    if (nextSegmentTimerRef.current) {
      clearTimeout(nextSegmentTimerRef.current);
      nextSegmentTimerRef.current = null;
    }
    if (animationTimerRef.current) {
      clearTimeout(animationTimerRef.current);
      animationTimerRef.current = null;
    }
  }, []);

  // The only place a segment starts: restart its animation and play its audio once.
  // Called by the Play button and by the auto-advance.
  const startSegment = useCallback(
    (index: number) => {
      const segment = animationCollection.segments[index];
      const runToken = ++runTokenRef.current;
      const isCurrentRun = () => runTokenRef.current === runToken;

      clearTimers();
      setAudioCompleted(false);
      setAnimationCompleted(false);

      playerRef.current?.restart();

      // The duration timer is the main "animation done" signal; SVGator's
      // 'end' event (handleAnimationComplete) can only make it sooner
      if (segment.animationDuration > 0) {
        animationTimerRef.current = setTimeout(() => {
          if (isCurrentRun()) {
            setAnimationCompleted(true);
          }
        }, segment.animationDuration);
      } else {
        setAnimationCompleted(true);
      }

      if (segment.audio) {
        playSound(segment.audio)
          .then((sound) => {
            sound?.addListener("playbackStatusUpdate", (status) => {
              if (status.isLoaded && status.didJustFinish && isCurrentRun()) {
                setAudioCompleted(true);
              }
            });
          })
          .catch((error) => {
            console.error("Error playing sound:", error);
            if (isCurrentRun()) {
              setAudioCompleted(true);
            }
          });
      } else {
        setAudioCompleted(true);
      }
    },
    [animationCollection, playSound, clearTimers],
  );

  // 1. Segment loading: a new segment begins with nothing completed
  useEffect(() => {
    clearTimers();
    setAudioCompleted(false);
    setAnimationCompleted(false);
  }, [currentSegmentIndex, animationCollection, clearTimers]);

  // 2. Start the segment the auto-advance moved to. Declared after the
  // segment loading effect so that effect's reset runs first.
  useEffect(() => {
    if (autoStartIndexRef.current !== currentSegmentIndex) return;
    autoStartIndexRef.current = null;
    startSegment(currentSegmentIndex);
  }, [currentSegmentIndex, startSegment]);

  const isFocused = useIsFocused();

  useEffect(() => {
    if (!isFocused && isPlaying) {
      console.log("Screen lost focus - pausing all activity");
      // Stop everything
      runTokenRef.current++;
      autoStartIndexRef.current = null;
      setIsPlaying(false);
      stopSound();
      pauseSound();

      // Clear timers
      clearTimers();

      // Reset state
      setCurrentSegmentIndex(0);
      setShowOverlay(true);
      setAudioCompleted(false);
      setAnimationCompleted(false);
    }
  }, [isFocused, isPlaying, stopSound, pauseSound, clearTimers]);

  // Keep screen awake while playing
  useEffect(() => {
    if (isPlaying) {
      activateKeepAwakeAsync("video-playback");
    } else {
      deactivateKeepAwake("video-playback");
    }

    // Cleanup on unmount
    return () => {
      deactivateKeepAwake("video-playback");
    };
  }, [isPlaying]);

  // Handle play button press: (re)start the current segment from its beginning
  const handlePlay = useCallback(() => {
    // Ensure svgContent is loaded before trying to play, especially if it relies on it.
    if (!svgContent) {
      console.warn("Play attempted before SVG content is loaded.");
      return;
    }

    setIsPlaying(true);
    setShowOverlay(false);
    startSegment(currentSegmentIndex);
  }, [currentSegmentIndex, startSegment, svgContent]);

  // Handle pause button press: stop the run; Play restarts the segment
  const handlePause = useCallback(() => {
    runTokenRef.current++;
    autoStartIndexRef.current = null;
    clearTimers();
    stopSound();
    playerRef.current?.pause();
    setIsPlaying(false);
    setShowOverlay(true);
  }, [clearTimers, stopSound]);

  // Keep the animation complete handler as a fallback
  // but don't rely on it as the primary mechanism
  const handleAnimationComplete = useCallback(() => {
    console.log("Animation complete callback fired");
    setAnimationCompleted(true);
  }, []);

  // Handle overlay visibility changes
  useEffect(() => {
    if (showOverlay) {
      // Show overlay with animation
      overlayOpacityValue.setValue(0);
      Animated.timing(overlayOpacityValue, {
        toValue: 1,
        duration: 300,
        useNativeDriver: true,
      }).start();
    } else {
      // Hide overlay with animation
      Animated.timing(overlayOpacityValue, {
        toValue: 0,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [showOverlay, overlayOpacityValue]);

  // Effect to handle segment completion and advance to next
  useEffect(() => {
    if (audioCompleted && animationCompleted && isPlaying) {
      // Wait 1 second before proceeding to next segment
      nextSegmentTimerRef.current = setTimeout(() => {
        if (currentSegmentIndex < animationCollection.segments.length - 1) {
          // Go to the next segment; effect 2 starts it after effect 1's reset
          autoStartIndexRef.current = currentSegmentIndex + 1;
          setCurrentSegmentIndex(currentSegmentIndex + 1);
        } else {
          // End of all segments, reset to original state
          setIsPlaying(false);
          setShowOverlay(true);
          setCurrentSegmentIndex(0);
        }
      }, 1300);
    }

    return () => {
      if (nextSegmentTimerRef.current) {
        clearTimeout(nextSegmentTimerRef.current);
      }
    };
  }, [
    audioCompleted,
    animationCompleted,
    currentSegmentIndex,
    animationCollection,
    isPlaying,
  ]);

  const progressValue = useSharedValue(0);
  const min = useSharedValue(0);
  const max = useSharedValue(animationCollection.segments.length - 1);

  useEffect(() => {
    // Update progress whenever current segment changes
    progressValue.value = currentSegmentIndex;
  }, [currentSegmentIndex, progressValue]);

  // Replace or enhance your existing cleanup useEffect
  useEffect(() => {
    return () => {
      console.log("Component unmounting - performing cleanup");
      // Stop any playing sounds
      setIsPlaying(false);
      stopSound();
      cleanup();

      // Clear any pending timers
      if (nextSegmentTimerRef.current) {
        clearTimeout(nextSegmentTimerRef.current);
        nextSegmentTimerRef.current = null;
      }
      if (animationTimerRef.current) {
        clearTimeout(animationTimerRef.current);
        animationTimerRef.current = null;
      }
    };
  }, [cleanup, stopSound]);

  const handleVideoContainerLayout = (event: LayoutChangeEvent) => {
    const { width, height } = event.nativeEvent.layout;
    setVideoContainerLayout({ width, height });
  };

  const svgNominalWidth = 900;
  const svgNominalHeight = 1600;
  const svgAspectRatio = svgNominalWidth / svgNominalHeight; // width/height

  const videoPlayerDimensions = useMemo(() => {
    if (!videoContainerLayout) {
      return { width: 0, height: 0, ready: false };
    }

    const { width: containerWidth, height: rawContainerHeight } =
      videoContainerLayout;
    // Adjust available height by subtracting the bottom inset.
    // This is crucial for ensuring the video content respects the tab navigator or other bottom obstructions.
    const containerHeight = rawContainerHeight;

    let targetWidth: number;
    let targetHeight: number;

    // Aspect ratio of SVG is W/H (900/1600)
    if (containerWidth / containerHeight > svgAspectRatio) {
      // Container is wider than SVG's aspect ratio (relative to its height), so height is the limiting dimension
      targetHeight = containerHeight;
      targetWidth = containerHeight * svgAspectRatio;
    } else {
      // Container is taller or same aspect ratio as SVG (relative to its width), so width is the limiting dimension
      targetWidth = containerWidth;
      targetHeight = containerWidth / svgAspectRatio;
    }

    return {
      width: Math.max(0, Math.floor(targetWidth)),
      height: Math.max(0, Math.floor(targetHeight)),
      ready: true,
    };
  }, [videoContainerLayout, svgAspectRatio]);

  return (
    <View style={globalStyles.safeAreaView}>
      {/* Top Bar */}
      <View className="flex-row items-center justify-between p-4">
        {/* Home Button */}
        <View className="flex-row items-center space-x-4">
          <Pressable onPress={navigateToHome} className="p-2">
            <View style={[{ width: 50, height: 50 }]}>
              <HomeButton {...homeColorProps} />
            </View>
          </Pressable>
        </View>
        {/* Progress Bar */}
        <View className="flex-1 flex-row items-center pl-2 pr-20">
          <View style={styles.sliderContainer}>
            <Slider
              style={styles.slider}
              sliderHeight={8}
              theme={{
                bubbleTextColor: APP_COLORS.green,
                minimumTrackTintColor: APP_COLORS.green,
                maximumTrackTintColor: APP_COLORS.grey,
                bubbleBackgroundColor: APP_COLORS.offwhite,
              }}
              progress={progressValue}
              minimumValue={min}
              maximumValue={max}
              disableTapEvent={true}
            />
          </View>
        </View>
      </View>

      {/* Video Screen */}
      <View
        style={styles.videoScreenContainer}
        onLayout={handleVideoContainerLayout}
      >
        {videoPlayerDimensions.ready && svgContent ? (
          <GuardedPressable
            // This Pressable defines the tappable area for pause, matching the scaled video.
            // Guarded like the Play button, so the second tap of a double tap
            // on Play, which lands here once Play is gone, doesn't pause the video.
            style={{
              width: videoPlayerDimensions.width,
              height: videoPlayerDimensions.height,
            }}
            onPress={handlePause}
            disabled={!isPlaying}
          >
            <VideoPlayer
              ref={playerRef}
              // @ts-ignore
              svgContent={svgContent}
              playing={isPlaying}
              onAnimationComplete={handleAnimationComplete}
              style={{ width: "100%", height: "100%" }}
              // Assuming VideoPlayer's internal WebView is styled to fill this Pressable (e.g. width: '100%', height: '100%')
            />
          </GuardedPressable>
        ) : (
          // Placeholder while dimensions are calculated or content is loading
          // Consider adding an ActivityIndicator if loading takes time
          <View style={{ flex: 1 }} /> // Takes up space to prevent layout jumps
        )}

        {/* Overlay When Paused */}
        {showOverlay &&
          svgContent && ( // Conditionally render based on svgContent as well
            <Animated.View
              style={[styles.overlayContainer, { opacity: overlayOpacity }]}
            >
              <BlurView
                intensity={40}
                tint="dark"
                style={styles.blurViewStyle} // Using StyleSheet for consistency
              >
                <View>
                  {/* Removed className="flex flex-row" as PlayButton is centered by BlurView */}
                  <GuardedPressable
                    onPress={handlePlay}
                    // className removed, BlurView handles centering
                  >
                    <PlayButton width={80} height={80} {...buttonColorProps} />
                  </GuardedPressable>
                </View>
              </BlurView>
            </Animated.View>
          )}
      </View>
    </View>
  );
};

export default InteractiveVideoPlayer;

const styles = StyleSheet.create({
  sliderContainer: {
    paddingHorizontal: 4,
    flex: 1,
    borderRadius: 8,
    overflow: "hidden",
  },
  slider: {
    height: 40,
  },
  videoScreenContainer: {
    // Styles for the main video area container
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  overlayContainer: {
    // Fills the videoScreenContainer
    ...StyleSheet.absoluteFill,
  },
  blurViewStyle: {
    // Fills its parent (overlayContainer) and centers content
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
});
