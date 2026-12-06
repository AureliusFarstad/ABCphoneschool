import pencilMap from "assets/alphabet/animation/pencil-map";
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
  // isAnimating: boolean;
};

type AnimatedLetterComponentRef = {
  animateLowercase: () => void;
  animateUppercase: () => void;
};

const AnimatedLetterComponent = forwardRef<
  AnimatedLetterComponentRef,
  AnimatedLetterComponentProps
>(({ name, onAnimationComplete, onAnimationStart }, ref) => {
  const lowercaseRef = useRef<SVGatorLetterRef>(null);
  const uppercaseRef = useRef<SVGatorLetterRef>(null);

  const animateLowercase = () => {
    if (lowercaseRef.current) {
      // !isAnimating &&
      onAnimationStart();
      lowercaseRef.current.play();
    }
  };

  const animateUppercase = () => {
    if (uppercaseRef.current) {
      // !isAnimating &&
      onAnimationStart();
      uppercaseRef.current.play();
    }
  };

  useImperativeHandle(ref, () => ({
    animateLowercase,
    animateUppercase,
  }));

  const handleLowercaseComplete = () => {
    onAnimationComplete(name);
  };

  const handleUppercaseComplete = () => {
    onAnimationComplete(name.toUpperCase());
  };

  const lowercasePage = getLetterPage(
    pencilMap,
    `lowercase_${name.toLowerCase()}_pencil`,
  );
  const uppercasePage = getLetterPage(
    pencilMap,
    `uppercase_${name.toLowerCase()}_pencil`,
  );

  return (
    <View className="z-100 absolute flex size-full flex-row justify-around border-purple-500">
      <View className="mb-16 flex w-[128px] items-center justify-center">
        {uppercasePage !== undefined && (
          <SVGatorLetter
            ref={uppercaseRef}
            html={uppercasePage}
            onAnimationComplete={handleUppercaseComplete}
          />
        )}
      </View>
      <View className="mb-16 flex w-[132px] items-center justify-center">
        {lowercasePage !== undefined && (
          <SVGatorLetter
            ref={lowercaseRef}
            html={lowercasePage}
            onAnimationComplete={handleLowercaseComplete}
          />
        )}
      </View>
    </View>
  );
});

export default AnimatedLetterComponent;
