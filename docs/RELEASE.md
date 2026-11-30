# Build and release

The project includes EAS Build profiles in `eas.json`:

- `preview`: internal Android APK and iOS ad-hoc/internal build.
- `production`: Android AAB and iOS App Store build.

## Prerequisites
1. An Expo account and EAS CLI login.
2. Apple Developer Program membership and signing credentials for iOS device/TestFlight builds.
3. Android app-signing credentials for Play Store distribution.
4. A deployed HTTPS API with persistent database, Redis, secure secrets, monitoring, backups, and completed privacy/terms review.
5. A configured `EXPO_PUBLIC_API_URL` EAS environment variable pointing to the deployed API.

## Commands
From the repository root:
```sh
npm install
npx eas-cli login
npx eas-cli build --platform android --profile preview
npx eas-cli build --platform ios --profile preview
npx eas-cli build --platform all --profile production
```

Do not publish a build from the current prototype. The current API is in-memory, the mobile app does not yet contain a native media player or full room/chat UI, and the draft legal documents require review. The preview profile is configuration only; no IPA, APK, or AAB has been generated or device-tested by this repository commit.
