import { router } from "expo-router";
import React from "react";

import LanguageSelectionScreen from "@/ui/components/language-select-screen";

// Opened from Home's top picture to change the language. It is its own screen
// on top of Home, so Android back and iOS swipe-back return to Home, and the
// saved language only changes when the learner confirms a new one here.
const ChangeLanguageScreen = () => (
  <LanguageSelectionScreen
    // Return to the Home below instead of stacking a second one, the same way
    // the other screens go Home.
    onConfirmed={() => router.dismissTo("/")}
  />
);

export default ChangeLanguageScreen;
