---
title: Development
---

[Documentation home](docs.md)

# Development

Rocket uses React Native, Expo SDK 58, and SQLite. Use **Node.js 22.13 or newer**.

See [Architecture](https://github.com/LucasMartinsVieira/rocket/blob/main/ARCHITECTURE.md) for the source layout and how the app stores library data, and [Code style](https://github.com/LucasMartinsVieira/rocket/blob/main/CODE_STYLE.md) for coding conventions.

## Run locally

```sh
npm ci
npm run android
```

For a development server without launching Android right away, run `npm start`. Use a compatible Expo Go build or development build on your device, or press `a` to launch an Android emulator.

## Checks

```sh
npm test
npm run typecheck
npm run build
```

`npm run build` exports an Android bundle locally; it does not produce an APK or require an Expo account. Installing dependencies sets up Husky hooks. Pre-commit checks staged files with Biome, and pre-push runs the three commands above. Run `npm run prepare` if the hooks need reinstalling.

## Build an Android APK

```sh
npx --yes eas-cli@27.10.0 login
npm run build:apk
```

The command uses the `preview` profile in `eas.json` to build a standalone APK with EAS. You need permission to build on the linked EAS project, or an EAS project of your own if you're building a fork. Follow the prompts to configure signing if necessary. Use the same app package and signing key for updates that install over an existing copy.

Download the APK from the EAS build link and open it on Android, or install it from a computer:

```sh
adb install -r path/to/rocket.apk
```

See the [Expo APK build guide](https://docs.expo.dev/build-reference/apk/). To change or publish the guides rather than the app, see [Publishing the documentation](publishing.md).

### Publish an Android update

1. Choose a higher `X.Y.Z` version and update `expo.version` in `app.json` and the versions in `package.json` and `package-lock.json`. The updater compares these three numeric components with the installed Android `versionName`. Rebuilding the same version won’t trigger a notice.
2. Keep the `com.personal.rocket` package, linked EAS project and existing signing key. The `preview` profile uses [remote version management](https://docs.expo.dev/build-reference/app-versions/) to increment Android `versionCode` on each build. Before the first build with this profile, check `npx --yes eas-cli@27.10.0 build:version:get -p android --profile preview`. If the counter is missing or behind, run `npx --yes eas-cli@27.10.0 build:version:set -p android --profile preview` and enter the last published code (1 for `v1.4.0`). Never lower the counter. The local `versionCode` is the initial baseline.
3. Run the checks above and `npm run build:apk`. With Android SDK tools, compare `apkanalyzer apk summary app.apk` and `apksigner verify --print-certs app.apk` for the previous and new APK. Check the package and signing certificate match, the new version name is correct and the new version code is higher.
4. On a test device, install the previous signed release. Create titles, reorder a list, add a note, journal entries and calendar plans where supported, and export a backup. Run `adb install -r app.apk` without uninstalling. Open Rocket offline, verify the data and list order after migration and a cold restart, and confirm **Settings → About** shows the new version and build. Test plan retention between two builds that support plans.
5. Create a GitHub release in `LucasMartinsVieira/rocket` with tag `vX.Y.Z`, readable notes and the signed APK named **`rocket-vX.Y.Z-android.apk`**. Finish uploading before publishing as stable. The updater ignores drafts, prereleases and missing, empty or differently named assets.
6. From an earlier updater-enabled build, verify the Library notice, dismissal across restarts, manual check, release note expansion, **View release on GitHub** destination and in-place update. Reopen the updated app and confirm the notice clears. Expo Go uses its own package and version, so update checks are unavailable there.
