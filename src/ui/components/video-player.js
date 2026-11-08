import SVGatorPlayer from "@svgator/react-native";
// @ts-ignore
import React, {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
} from "react";
import WebView from "react-native-webview";

const VideoPlayer = forwardRef(
  // @ts-ignore
  ({ onAnimationComplete, svgContent, playing, ...props }, ref) => {
    const webViewRef = useRef(null);
    // Each slide is a new page. Until it has loaded, injected code would run
    // in the previous slide's page, so commands are dropped and onLoadEnd
    // starts the new page instead.
    const isPageLoadedRef = useRef(false);

    useLayoutEffect(() => {
      isPageLoadedRef.current = false;
    }, [svgContent]);

    // Debug the wrapping process
    console.log("=== WRAPPING DEBUG ===");
    console.log("Raw svgContent type:", typeof svgContent);
    console.log("Raw svgContent length:", svgContent?.length);
    if (typeof svgContent === "string") {
      console.log("Contains <svg>:", svgContent.includes("<svg"));
      console.log(
        "Contains SVGator:",
        svgContent.includes("SVGator") || svgContent.includes("svgator"),
      );
      console.log("First 200 chars:", svgContent.substring(0, 200));
    }

    const wrappedHtml = SVGatorPlayer.wrapPage(svgContent);

    console.log("Wrapped HTML length:", wrappedHtml?.length);
    console.log(
      "Wrapped HTML contains SVGator:",
      wrappedHtml?.includes("SVGator") || wrappedHtml?.includes("svgator"),
    );
    console.log("=== END WRAPPING DEBUG ===");

    // @ts-ignore
    const injectJavaScript = (code) => {
      if (isPageLoadedRef.current) {
        // @ts-ignore
        webViewRef.current?.injectJavaScript(`
          (function() {
            try {
              ${code}
            } catch (error) {
              console.error('Error in injected JavaScript:', error);
            }
          })();
          true;
        `);
      }
    };

    const restart = () => {
      console.log("=== RESTART METHOD CALLED ===");
      injectJavaScript(`
        console.log('--- RESTART DEBUG START ---');
        const svg = document.querySelector('svg');

        if (!svg) {
          console.error('SVG element not found');
          return;
        }

        if (!svg.svgatorPlayer) {
          console.error('svgatorPlayer not found on SVG element');
          return;
        }

        // ready() runs the callback now, or once the player has initialised
        svg.svgatorPlayer.ready(function(player) {
          player.restart();
        });
        console.log('--- RESTART DEBUG END ---');
      `);
    };

    useImperativeHandle(ref, () => ({
      play: () => {
        console.log("=== PLAY METHOD CALLED ===");
        injectJavaScript(`
          console.log('--- PLAY DEBUG START ---');
          const svg = document.querySelector('svg');
          
          if (!svg) {
            console.error('SVG element not found');
            console.log('Available elements in body:', document.body.innerHTML.substring(0, 300));
            return;
          }
          
          console.log('SVG found, checking svgatorPlayer...');
          console.log('SVG tagName:', svg.tagName);
          console.log('SVG id:', svg.id);
          console.log('SVG class:', svg.className);
          
          if (!svg.svgatorPlayer) {
            console.error('svgatorPlayer not found on SVG element');
            
            // Check if SVGator is loaded at all
            console.log('Checking for SVGator globally...');
            console.log('window.SVGatorPlayer:', typeof window.SVGatorPlayer);
            console.log('window.SVGator:', typeof window.SVGator);
            
            // List all properties on the SVG element
            console.log('SVG element properties:', Object.getOwnPropertyNames(svg));
            return;
          }
          
          console.log('svgatorPlayer found!');
          console.log('svgatorPlayer object:', svg.svgatorPlayer);
          console.log('svgatorPlayer methods:', Object.getOwnPropertyNames(svg.svgatorPlayer));
          console.log('Current state:', svg.svgatorPlayer.getState ? svg.svgatorPlayer.getState() : 'getState not available');
          console.log('Duration:', svg.svgatorPlayer.getDuration ? svg.svgatorPlayer.getDuration() : 'getDuration not available');
          
          console.log('Calling play()...');
          svg.svgatorPlayer.play();
          
          // Check state after play
          setTimeout(() => {
            console.log('State after play:', svg.svgatorPlayer.getState ? svg.svgatorPlayer.getState() : 'getState not available');
          }, 100);
          
          console.log('--- PLAY DEBUG END ---');
        `);
      },
      pause: () => {
        console.log("=== PAUSE METHOD CALLED ===");
        injectJavaScript(`
          console.log('--- PAUSE DEBUG START ---');
          const svg = document.querySelector('svg');
          
          if (!svg) {
            console.error('SVG element not found');
            return;
          }
          
          if (!svg.svgatorPlayer) {
            console.error('svgatorPlayer not found on SVG element');
            return;
          }
          
          console.log('svgatorPlayer found, calling pause method');
          svg.svgatorPlayer.pause();
          console.log('--- PAUSE DEBUG END ---');
        `);
      },
      restart,
    }));

    // @ts-ignore
    const onMessage = (event) => {
      console.log("Message received:", event.nativeEvent.data);
      try {
        const data = JSON.parse(event.nativeEvent.data);
        // Ignore an end that arrives while paused or before Play
        if (data.event === "animationComplete" && playing) {
          console.log("Animation complete event received");
          onAnimationComplete && onAnimationComplete();
        }
      } catch (error) {
        console.error("Error parsing message:", error);
      }
    };

    const { newProps, styles: svgatorStyles } = SVGatorPlayer.getWebViewProps(
      props,
      wrappedHtml,
    );

    // Ensure the WebView itself takes 100% width and height of its allocated space
    const webViewFinalStyle = {
      ...(svgatorStyles && typeof svgatorStyles.style === "object"
        ? svgatorStyles.style
        : {}),
      width: "100%",
      height: "100%",
    };

    return (
      // @ts-ignore
      <WebView
        ref={webViewRef}
        {...newProps}
        source={{ html: wrappedHtml }}
        containerStyle={svgatorStyles ? svgatorStyles.container : undefined}
        style={webViewFinalStyle}
        onMessage={onMessage}
        // @ts-ignore
        onError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error("WebView error: ", nativeEvent);
        }}
        // @ts-ignore
        onHttpError={(syntheticEvent) => {
          const { nativeEvent } = syntheticEvent;
          console.error("WebView HTTP error: ", nativeEvent);
        }}
        onLoadEnd={() => {
          console.log("WebView content loaded");
          isPageLoadedRef.current = true;
          // A slide that loads during playback (the next segment, or Play
          // pressed before the page was ready) starts from its beginning
          if (playing) {
            restart();
          }
        }}
        // Runs on every page load, so every slide gets its own 'end' listener
        injectedJavaScript={`
          (function() {
            const svg = document.querySelector('svg');
            if (!svg || !svg.svgatorPlayer) {
              return;
            }
            svg.svgatorPlayer.ready(function(player) {
              player.on('end', function() {
                window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'animationComplete' }));
              });
            });
          })();

          window.addEventListener('load', function() {
            console.log('Window load event fired');
            window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'windowLoaded' }));
          });
          
          // Also listen for DOMContentLoaded
          document.addEventListener('DOMContentLoaded', function() {
            console.log('DOMContentLoaded event fired');
            window.ReactNativeWebView.postMessage(JSON.stringify({ event: 'domReady' }));
          });
          
          true;
        `}
      />
    );
  },
);

export default VideoPlayer;
