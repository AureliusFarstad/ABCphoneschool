# Refugee Literacy Project

## Introduction

"Refugee Literacy Project" is a project aimed at addressing the pressing issue of limited literacy skills among some refugees in Europe. The project recognizes the critical role that literacy plays in a person's life, influencing integration, access to opportunities, and overall well-being. Through this initiative, we aspire to **develop a highly accessible digital resource to support analphabetic adults in acquiring fundamental literacy skills**, thus enabling them to rebuild their lives with confidence in a new and unfamiliar environment.

## Features

- Multilingual Learning: Access learning materials in various languages commonly spoken by refugees in Europe, ensuring an inclusive learning experience.
- LetterIntroduction and Phonics: Master the alphabet, letter sounds, and blending through interactive exercises, crucial for foundational literacy skills.
- Vocabulary Building: Expand vocabulary with essential words related to daily life, using interactive flashcards and audio pronunciation.
- Culturally Relevant Content: Learn from culturally sensitive examples and stories that resonate with the experiences of refugees in Europe.
- Accessibility: The app provides audio recordings and an intuitive visual design to ensure accessibility for learners with varying literacy levels.
  Getting Started
- Access: The app is completely free, has no mandatory sign-up, and works offline.

## Prerequisites

Before setting up the project, make sure you have the following installed:

- Node.js: Make sure you have Node.js installed. If not, download and install it from the official website.
- Expo CLI: Install the Expo CLI globally using pnpm.

`pnpm install -g expo-cli`

## Installation

Follow these steps to set up and install the project:

1. Clone the project repository from GitHub:

`git clone https://github.com/AureliusFarstad/refugee-literacy-project/
cd refugee-literacy-project`

2. Install project dependencies using pnpm:

`pnpm install`

3. Build the project for ios/android

`pnpm ios`

The `ios/` and `android/` folders are generated from `app.config.ts` and are not committed. After changing `app.config.ts` or adding a native dependency, regenerate them with `pnpm prebuild --clean`.

4. Start the Development Server:

`pnpm start`

This will start the Expo development server.

## Testing

### Screen sleep

The app keeps the screen on while audio plays and while a video is playing, then lets it sleep. Dev builds hide this, because Expo's dev tools keep the screen on for the whole session. To let the screen sleep in a dev build, start the development server with:

`EXPO_PUBLIC_TEST_SCREEN_SLEEP=1 pnpm start`

About 3 seconds after launch the app drops the dev tools' hold, and the screen then sleeps as it would in a release build. The variable is read when the bundle is built, so restart the development server to turn it on or off.

On the Android emulator, also stop the screen staying on while charging and shorten the timeout (Android's minimum is 10 seconds):

```
adb shell settings put global stay_on_while_plugged_in 0
adb shell settings put system screen_off_timeout 8000
```

`adb shell dumpsys window windows | grep -c KEEP_SCREEN_ON` prints 1 while the app holds the screen on, and `adb shell dumpsys power | grep mWakefulness` shows whether the screen is awake. Put the settings back afterwards, e.g. `stay_on_while_plugged_in 1` and `screen_off_timeout 2147483647`.

The iOS simulator never locks the screen, so test screen sleep on iOS with a real device.

## Contributing

We welcome contributions! If you'd like to contribute to the project, please contact us at team@refugeeliteracy.org

## License

This project is licensed under [The MIT License] - see the LICENSE file for details.
