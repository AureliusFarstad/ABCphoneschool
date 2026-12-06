import SVGatorPlayer from "@svgator/react-native";
import React, { forwardRef, useImperativeHandle, useMemo, useRef } from "react";
import type { DimensionValue } from "react-native";
import WebView, { type WebViewMessageEvent } from "react-native-webview";

const END_MESSAGE = "svgator-letter:end";

// react-native-webview runs injectedJavaScript after every page load, so a
// reloaded page gets the listener again. The window flag stops a second run on
// the same page from adding a second listener. Until the SVGator player script
// has run, svgatorPlayer is a stub whose ready() queues the callback; the real
// player calls it with itself.
const LISTEN_FOR_END = `(function () {
  var svg = document.querySelector("svg");
  if (!svg || !svg.svgatorPlayer || window.svgatorLetterListening) return;
  window.svgatorLetterListening = true;
  svg.svgatorPlayer.ready(function (player) {
    player.on("end", function () {
      window.ReactNativeWebView.postMessage("${END_MESSAGE}");
    });
  });
})();
true;`;

const callPlayer = (method: "play" | "stop") => `(function () {
  var svg = document.querySelector("svg");
  if (!svg || !svg.svgatorPlayer) return;
  svg.svgatorPlayer.ready(function (player) {
    player.${method}();
  });
})();
true;`;

const PLAY = callPlayer("play");
const STOP = callPlayer("stop");

/** Looks up a page in pencil-map.js or dot_to_trace.js, and warns in dev when there is none. */
export const getLetterPage = (
  pages: Record<string, string | undefined>,
  key: string,
) => {
  const page = pages[key];
  if (page === undefined && __DEV__) {
    console.warn(`No SVGator letter animation named "${key}"`);
  }
  return page;
};

export type SVGatorLetterRef = {
  play: () => void;
};

type SVGatorLetterProps = {
  /** An entry of pencil-map.js or dot_to_trace.js: already a whole HTML page. */
  html: string;
  onAnimationComplete?: () => void;
  /** Stop the player when the animation ends, which puts it back at the start. */
  resetOnEnd?: boolean;
  // Passed to SVGatorPlayer.getWebViewProps, which sizes the WebView from the
  // SVG's viewBox when they are left out.
  width?: DimensionValue;
  height?: DimensionValue;
};

/** Plays one SVGator letter export in a WebView. */
export const SVGatorLetter = forwardRef<SVGatorLetterRef, SVGatorLetterProps>(
  ({ html, onAnimationComplete, resetOnEnd = false, ...sizeProps }, ref) => {
    // The typings declare `class WebView<P = undefined>`, and with P left at
    // undefined its props (WebViewProps & undefined) are never.
    const webViewRef = useRef<WebView<object>>(null);
    // The page that last finished loading, and whether play() came before it did.
    const loadedHtml = useRef<string | null>(null);
    const playWhenLoaded = useRef(false);

    useImperativeHandle(ref, () => ({
      play: () => {
        if (loadedHtml.current === html) {
          webViewRef.current?.injectJavaScript(PLAY);
        } else {
          playWhenLoaded.current = true;
        }
      },
    }));

    const onLoadEnd = () => {
      loadedHtml.current = html;
      if (playWhenLoaded.current) {
        playWhenLoaded.current = false;
        webViewRef.current?.injectJavaScript(PLAY);
      }
    };

    const onMessage = (event: WebViewMessageEvent) => {
      if (event.nativeEvent.data !== END_MESSAGE) return;
      if (resetOnEnd) {
        webViewRef.current?.injectJavaScript(STOP);
      }
      onAnimationComplete?.();
    };

    const source = useMemo(() => ({ html }), [html]);
    const { newProps, styles } = SVGatorPlayer.getWebViewProps(sizeProps, html);

    return (
      <WebView<object>
        ref={webViewRef}
        {...newProps}
        source={source}
        containerStyle={styles.container}
        style={styles.style}
        injectedJavaScript={LISTEN_FOR_END}
        onLoadEnd={onLoadEnd}
        onMessage={onMessage}
        onError={(event) => {
          console.error("SVGator letter WebView error:", event.nativeEvent);
        }}
      />
    );
  },
);
