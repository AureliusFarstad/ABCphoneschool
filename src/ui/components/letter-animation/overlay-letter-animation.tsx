import dotToTrace from "assets/alphabet/animation/dot_to_trace";
import React, { forwardRef, useImperativeHandle, useRef } from "react";
import { View } from "react-native";

import {
  getLetterPage,
  SVGatorLetter,
  type SVGatorLetterRef,
} from "./svgator-letter";

type AnimatedLetterComponentProps = {
  name: string;
  onAnimationComplete: (letter: string) => void;
  onAnimationStart: () => void;
  isAnimating: boolean;
  isOverlayAnimation: boolean;
};

type AnimatedLetterComponentRef = {
  animateLowercase: () => void;
};

const OverlayLetterAnimation = forwardRef<
  AnimatedLetterComponentRef,
  AnimatedLetterComponentProps
>(({ name, onAnimationComplete, onAnimationStart, isAnimating }, ref) => {
  const lowercaseRef = useRef<SVGatorLetterRef>(null);

  // Plays whichever case `name` is in, despite the name.
  const animateLowercase = () => {
    if (!isAnimating && lowercaseRef.current) {
      onAnimationStart();
      lowercaseRef.current.play();
    }
  };

  useImperativeHandle(ref, () => ({
    animateLowercase,
  }));

  const handleLowercaseComplete = () => {
    onAnimationComplete(name);
  };

  const letterCase = name === name.toUpperCase() ? "uppercase" : "lowercase";
  const page = getLetterPage(
    dotToTrace,
    `${letterCase}_${name.toLowerCase()}_dot`,
  );
  if (page === undefined) return null;

  return (
    <View className="z-200 absolute inset-0 flex size-full h-[356] flex-row justify-around   border-purple-500   bg-transparent">
      <View className="flex  w-[300] items-center justify-center  ">
        <SVGatorLetter
          ref={lowercaseRef}
          html={page}
          onAnimationComplete={handleLowercaseComplete}
          resetOnEnd
        />
      </View>
    </View>
  );
});

export default OverlayLetterAnimation;
