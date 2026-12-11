import "../../global.css";

import FontAwesome from "@expo/vector-icons/FontAwesome";
import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  useFonts,
} from "@expo-google-fonts/inter";
import { setAudioModeAsync } from "expo-audio";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { Stack, ThemeProvider, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useCallback, useEffect, useRef } from "react";
import { LogBox } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";

import { audioStoreActions, useAudioStore } from "@/core/store/audio";
import { theme } from "@/core/useThemeConfig";
import { LetterCaseProvider } from "@/ui/core/headers/letter-case-context";

export {
  // Catch any errors thrown by the Layout component.
  ErrorBoundary,
} from "expo-router";

export const unstable_settings = {
  // Ensure that reloading on `/modal` keeps a back button present.
  initialRouteName: "index",
};

LogBox.ignoreLogs([`Text strings must be rendered within a <Text> component.`]);

// Prevent the splash screen from auto-hiding before asset loading is complete.
SplashScreen.preventAutoHideAsync();

// Play clips even when the phone is on silent, and pause other apps' audio
// (music, podcasts) while a clip plays.
setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix" });

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Thomas: require("@/assets/fonts/ThomasDraft.ttf"),
    ...FontAwesome.font,
  });

  // Expo Router uses Error Boundaries to catch errors in the navigation tree.
  useEffect(() => {
    if (error) throw error;
  }, [error]);

  const onLayoutRootView = useCallback(async () => {
    if (loaded) {
      // This tells the splash screen to hide immediately! If we call this after
      // `setAppIsReady`, then we may see a blank screen while the app is
      // loading its initial state and rendering its first pixels. So instead,
      // we hide the splash screen once we know the root view has already
      // performed layout.
      await SplashScreen.hideAsync();
    }
  }, [loaded]);

  if (!loaded) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }} onLayout={onLayoutRootView}>
      <ThemeProvider value={theme}>
        <LetterCaseProvider>
          <RootLayoutNav />
        </LetterCaseProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function NavigationAudioHandler() {
  const pathname = usePathname();
  const previousPathnameRef = useRef<string | undefined>(undefined);

  useEffect(() => {
    // Stop audio when route changes
    if (
      previousPathnameRef.current !== undefined &&
      previousPathnameRef.current !== pathname
    ) {
      audioStoreActions.stopAllAudio();
    }

    previousPathnameRef.current = pathname;
  }, [pathname]);

  return null;
}

// Keeps the screen on while any sound registered with the audio store plays.
// Releasing it a little later bridges the gaps between guidance clips (~0.7 s)
// and between video slides (1.3 s).
const KEEP_AWAKE_RELEASE_DELAY_MS = 2000;

function KeepAwakeWhileAudio() {
  const isPlaying = useAudioStore.use.isPlaying();

  useEffect(() => {
    if (isPlaying) {
      activateKeepAwakeAsync("app-audio");
      return;
    }
    const timer = setTimeout(
      () => deactivateKeepAwake("app-audio"),
      KEEP_AWAKE_RELEASE_DELAY_MS,
    );
    return () => clearTimeout(timer);
  }, [isPlaying]);

  // Dev builds keep the screen on for the whole session (Expo's withDevTools
  // holds ExpoKeepAwakeDefaultTag), which hides screen sleep bugs. Set
  // EXPO_PUBLIC_TEST_SCREEN_SLEEP=1 to drop that hold. withDevTools takes it
  // asynchronously, hence the delay.
  useEffect(() => {
    if (!__DEV__ || process.env.EXPO_PUBLIC_TEST_SCREEN_SLEEP !== "1") return;
    const timer = setTimeout(
      () => deactivateKeepAwake("ExpoKeepAwakeDefaultTag"),
      3000,
    );
    return () => clearTimeout(timer);
  }, []);

  return null;
}

function RootLayoutNav() {
  return (
    <>
      <NavigationAudioHandler />
      <KeepAwakeWhileAudio />
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="language" options={{ headerShown: false }} />
        <Stack.Screen name="(level-one)" options={{ headerShown: false }} />
        <Stack.Screen name="(level-two)" options={{ headerShown: false }} />
        <Stack.Screen name="(level-three)" options={{ headerShown: false }} />
        <Stack.Screen name="(level-four)" options={{ headerShown: false }} />
        {/* Define video screens (maybe don't need this:) */}
        <Stack.Screen
          name="(videos)/welcome"
          options={{
            animation: "slide_from_bottom",
            presentation: "fullScreenModal",
            headerShown: false,
            headerShadowVisible: false,
          }}
        />
        <Stack.Screen
          name="(videos)/little-and-often"
          options={{
            animation: "slide_from_bottom",
            presentation: "fullScreenModal",
            headerShown: false,
            headerShadowVisible: false,
          }}
        />
      </Stack>
    </>
  );
}
