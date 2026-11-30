# Build and release

## GitHub Actions iOS IPA workflow

The repository includes `.github/workflows/build-ios.yml`. It is manually triggered from GitHub Actions and uses EAS Build to produce a signed IPA, then downloads the finished application archive and uploads it as a GitHub Actions artifact.

### One-time setup
1. Create/sign in to an Expo account and install EAS CLI locally.
2. From `apps/mobile`, run `npx eas-cli@latest init` and link the app to an Expo project. Copy its project UUID.
3. In GitHub repository Settings → Secrets and variables → Actions, add:
   - `EXPO_TOKEN`: Expo access token with permission to build this project.
   - `EAS_PROJECT_ID`: UUID from the linked Expo project.
4. In the Expo project, configure EAS environment variables:
   - `EXPO_PUBLIC_API_URL` in both `preview` and `production`, pointing to the deployed HTTPS API.
5. Configure Apple signing credentials once. An Apple Developer Program membership is required for signed device builds. Run `npx eas-cli@latest credentials:configure-build -p ios -e production` from `apps/mobile` and follow the Apple credential setup. EAS must have a valid distribution certificate and provisioning profile.
6. For the `preview` ad-hoc profile, register the target iPhone/iPad UDID with `npx eas-cli@latest device:create` and configure the preview credentials.

Never put the Expo token, Apple private keys, provisioning profiles, or backend secrets in Git.

### Run the workflow
1. Open the repository's Actions tab.
2. Select **Build iOS IPA** → **Run workflow**.
3. Choose:
   - `production`: signed App Store/TestFlight distribution IPA.
   - `preview`: ad-hoc IPA; only registered devices can install it.
4. When the job completes, download the `WatchUsParty-iOS-...` artifact from the workflow run.

A production/store IPA is normally distributed to devices through TestFlight/App Store after App Store Connect submission. The preview IPA is the direct-install option for registered devices.

## Build profiles
- `apps/mobile/eas.json` is the authoritative EAS config (the root `eas.json` is retained for reference only).
- `preview`: internal iOS ad-hoc and Android APK.
- `production`: iOS store IPA and Android AAB.

## Backend prerequisite
A build can compile without a live API, but login/party features will not work unless `EXPO_PUBLIC_API_URL` points to a deployed HTTPS API. Deploy PostgreSQL, apply migrations with `npm --workspace @watchusparty/api run db:migrate`, configure a strong `JWT_SECRET` and allowed `CORS_ORIGIN`, enable TLS, backups, monitoring, and retention/deletion procedures before inviting users.

No signed IPA has been generated yet. This workflow is configured but cannot complete until the Expo project ID/token and Apple signing credentials are supplied.
