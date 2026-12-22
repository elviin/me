# Publishing ME

## Chrome Web Store 0.2.0

This is a release candidate for a first free, unlisted item. These commands create local files only. The workflow never accesses a store account or publishes a release.

Use Node.js 22.12+ with npm, Python 3.9+ (standard library), unzip and Playwright Chromium on macOS or Linux. Start in `me/`.

```sh
npm ci
npx playwright install chromium
npm run check:release
cd release
shasum -a 256 -c ME-chrome-0.2.0.zip.sha256
```

- `npm run build:chrome` builds an isolated unpacked extension in `me/release/chrome/`. Load this folder for manual testing. Chrome 120 matches the shared build target.
- `npm run package:chrome` builds, validates and writes `me/release/ME-chrome-0.2.0.zip` and its sibling `.zip.sha256`. Only upload the ZIP. Fixed entry order, timestamps, permissions and uncompressed bytes avoid compressor variation. Rebuild from the same commit, lockfile, assets and unmodified line endings. Compare digests before upload.
- `npm run check:release` packages, runs the Node and development Chromium suites, then tests the package, listing and Pages fixtures. It rebuilds and compares bytes. The browser test extracts the ZIP and loads it in a temporary profile with synthetic rates and financial data.
- `npm run assets:chrome` regenerates the English PNGs in [store/chrome](../store/chrome/) from the ZIP and [original sample shop illustrations](../docs/review/index.html). Use macOS for consistent system fonts. Review crops and density manually. Assets are outside the upload.
- [GitHub Actions](../.github/workflows/extension.yml) runs on PRs to master, pushes to master, version tags and manual dispatch. The downloadable artifact contains the tested ZIP and checksum. It expires after 14 days.

Follow the [publisher checklist](../store/chrome/release-checklist.md), [listing](../store/chrome/listing.md), [privacy answers](../store/chrome/privacy-disclosures.md), [permission explanations](../store/chrome/permission-justifications.md) and [reviewer walkthrough](../store/chrome/reviewer-instructions.md). Wait for the approved Pages deployment before submitting. Increment the manifest version for every new upload. Record the assigned item ID and preserve it when moving from Unlisted to Public.

## Build choices and privacy

The Chrome candidate drops optional native messaging and compiles out the native transport and permission request. It hides the storage picker, uses only local storage, and refuses to load or overwrite a protected record. That reduces installation requirements and permissions but leaves amounts readable to anyone with browser profile access. Screen masking is visual only. Keep the original installation for Keychain access. Moving from one ID to another requires separate setup.

`npm run build` still writes `distribution/` for unpacked Chrome and Edge, including the optional macOS integration. `npm run build:ios` uses that build and the separate Swift handler. Use the store-specific output only for the first Chrome item. Test a future Edge store variant and registration separately.

## Microsoft Edge Add-ons

- Enroll in the [Edge program in Partner Center](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/create-dev-account). Registration is free. Choose individual or company ownership deliberately.
- Test the Chromium package in stable Edge. Create a [new extension submission](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/publish-extension), upload the ZIP, supply the listing, availability, privacy policy, disclosures and certification notes, and record the Edge ID. Test updates independently of Chrome.

## Future desktop Keychain distribution

If shipping the macOS helper, provide an installer and removal instructions, review [signing and notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution), and register the correct store ID for each browser. Keep [native host permissions](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/developer-guide/native-messaging) and the compiled origin check consistent. Verify both browsers using store-installed copies. An unpacked profile may have a different identity. Give testers instructions to re-enter settings safely and retire old Keychain items from the original installation.

## Safari on iOS, iPadOS and macOS

- Enroll in the [Apple Developer Program](https://developer.apple.com/programs/whats-included/) at USD 99 per year or local equivalent. Register production app and extension identifiers, choose the team and configure signing. The current build is an unsigned iOS simulator app. Add a macOS containing app and Safari extension target with the same shared web assets.
- Apple offers [web packaging](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect). Use the [Xcode workflow](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari) for ME to retain the custom Swift [native messaging handler](https://developer.apple.com/documentation/safariservices/messaging-between-the-app-and-javascript-in-a-safari-web-extension) and Keychain integration. Test the sandboxed Mac extension separately from the Chrome and Edge helper. Only the extension handler currently accesses Keychain items.
- Create the app record in App Store Connect and [add the macOS platform](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-platforms/) if using one multiplatform record. Check [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) sections 4.4 and 5.1. Include useful setup and support in the containing app, an accessible privacy policy link in the app and listing, platform screenshots, [privacy responses](https://developer.apple.com/app-store/app-privacy-details/) and review instructions. Review required-reason API use and signing on each target.
- Archive production builds, validate, upload to App Store Connect, test through TestFlight and submit each platform for review. Check Safari site permissions, private unlocking, cancellation, offline behavior and updates on real hardware.
