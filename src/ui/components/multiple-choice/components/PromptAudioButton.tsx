import type { AudioSource } from "expo-audio";
import React, { createContext, useContext } from "react";

import { APP_COLORS } from "@/constants/routes";
import { AnimatedAudioButton } from "@/ui/icons/animated-audio-button-wrapper";
import { PulsingButtonWrapper } from "@/ui/icons/pulsing-button-wrapper";

/**
 * What a prompt button needs to know about the current card. WordChoiceScreen
 * provides it around the card, because the screens build the prompt button
 * themselves in `renderFrontCard`.
 */
type PromptState = {
  /** The learner hasn't played this card's prompt yet: answers are locked. */
  isAwaitingPrompt: boolean;
  /** Goes up each time a locked answer is tapped, to nudge the prompt button. */
  promptNudgeCount: number;
  /** Unlocks the answers once the prompt sound has started. */
  onPromptPlayed: () => void;
};

export const PromptStateContext = createContext<PromptState | undefined>(
  undefined,
);

type PromptAudioButtonProps = {
  audioSource: AudioSource | string;
  width: number;
  height: number;
  children: React.ReactNode;
};

/**
 * The audio button on the front of a WordChoiceScreen card. Until it has been
 * played, it pulses to invite a tap and bounces when a locked answer is
 * tapped. Use it inside `renderFrontCard` in place of AnimatedAudioButton.
 */
export const PromptAudioButton = ({
  audioSource,
  width,
  height,
  children,
}: PromptAudioButtonProps) => {
  const promptState = useContext(PromptStateContext);
  if (promptState === undefined) {
    throw new Error("PromptAudioButton must be used inside WordChoiceScreen");
  }

  return (
    <AnimatedAudioButton
      audioSource={audioSource}
      width={width}
      height={height}
      onPress={promptState.onPromptPlayed}
    >
      <PulsingButtonWrapper
        isActive={promptState.isAwaitingPrompt}
        nudgeKey={promptState.promptNudgeCount}
        // Green, the app's "press here" colour, chosen by the maintainer
        color={APP_COLORS.green}
        width={width}
        height={height}
      >
        {children}
      </PulsingButtonWrapper>
    </AnimatedAudioButton>
  );
};
