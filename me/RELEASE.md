# Publishing ME

This is a release plan. The checked-in build supports local development. No developer accounts or store listings are created by the build.

## Recommended sequence

1. Decide who owns the publisher accounts, support address and privacy page. Check for an existing listing before creating a new one. Preserve the existing store identity and increment its version if there is one.
2. Prepare Chrome and Edge drafts together. Test each store’s assigned extension ID. Start with a limited audience before public release.
3. In parallel, prepare native Safari builds in Xcode. Test on a physical iPhone, iPad and Mac before submission.

## Chrome Web Store

- Register in the [developer dashboard](https://developer.chrome.com/docs/webstore/register), pay Google's one-time fee and enable [two-step verification](https://developer.chrome.com/docs/webstore/program-policies/two-step-verification).
- Follow the [submission flow](https://developer.chrome.com/docs/webstore/publish). Upload a ZIP with manifest.json at its root, including the complete _locales directory. Record the [item ID](https://developer.chrome.com/docs/extensions/reference/manifest/key).
- Complete store details, the [privacy declaration](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy), test instructions and distribution. Use a square 128 px store icon and [screenshots](https://developer.chrome.com/docs/webstore/images) featuring a fictional budget.

## Microsoft Edge Add-ons

- Enroll in the [Edge program in Partner Center](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/create-dev-account). Registration is free. Choose individual or company ownership deliberately.
- Test the Chromium package in stable Edge. Create a [new extension submission](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/publish/publish-extension), upload the ZIP, supply the listing, availability, privacy policy, disclosures and certification notes, and record the Edge ID. Test updates independently of Chrome.

## Desktop Keychain decision

The current development build offers a separately compiled native helper. The ZIP alone cannot install it. For a first store release, consider a dedicated browser-storage-only package that omits both the nativeMessaging permission and Keychain choices. This package has **not** been built yet. Never silently copy Keychain data to browser storage. If upgrading an existing listing with vault users, preserve working vault access before releasing an update.

If shipping the macOS helper, provide an installer and removal instructions, review [signing and notarization](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution), and register the correct store ID for each browser. Keep [native host permissions](https://learn.microsoft.com/en-us/microsoft-edge/extensions-chromium/developer-guide/native-messaging) and the compiled origin check consistent. Verify both browsers using store-installed copies. An unpacked profile may have a different identity. Give testers instructions to re-enter settings safely and retire old Keychain items from the original installation.

## Safari on iOS, iPadOS and macOS

- Enroll in the [Apple Developer Program](https://developer.apple.com/programs/whats-included/) at USD 99 per year or local equivalent. Register production app and extension identifiers, choose the team and configure signing. The current build is an unsigned iOS simulator app. Add a macOS containing app and Safari extension target with the same shared web assets.
- Apple offers [web packaging](https://developer.apple.com/documentation/safariservices/packaging-and-distributing-safari-web-extensions-with-app-store-connect). Use the [Xcode workflow](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari) for ME to retain the custom Swift [native messaging handler](https://developer.apple.com/documentation/safariservices/messaging-between-the-app-and-javascript-in-a-safari-web-extension) and Keychain integration. Test the sandboxed Mac extension separately from the Chrome and Edge helper. Only the extension handler currently accesses Keychain items.
- Create the app record in App Store Connect and [add the macOS platform](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-platforms/) if using one multiplatform record. Check [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) sections 4.4 and 5.1. Include useful setup and support in the containing app, an accessible privacy policy link in the app and listing, platform screenshots, [privacy responses](https://developer.apple.com/app-store/app-privacy-details/) and review instructions. Review required-reason API use and signing on each target.
- Archive production builds, validate, upload to App Store Connect, test through TestFlight and submit each platform for review. Check Safari site permissions, private unlocking, cancellation, offline behavior and updates on real hardware.

## Shared submission materials

**Single purpose** — Show how much work and commuting time a purchase represents after fixed monthly expenses.

- Explain why the extension reads prices on arbitrary HTTP and HTTPS pages. It scans text locally, skips editable areas and inserts badges. Consider optional per-site access before release. In-app site filters control annotation and do not revoke browser permissions.
- Disclose local storage of the budget, preferences, site lists and rate cache. Explain Keychain modes only for builds that include them. Explain how to remove data, and that displayed estimates can reveal the spending rate. Provide a public privacy policy and support contact. Check [Google’s disclosure requirements](https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements).
- Document the fixed request to api.frankfurter.dev for a full table of ECB rates. ME does not send selected currencies, income, prices, site lists or page URLs. Like other web requests this exposes network metadata such as an IP address. Verify the provider's handling and each store's definitions before completing declarations.
- Supply localized copy and screenshots for the listings offered. Check brand and artwork rights and include license notices. Use test data for the listing, screenshots and review instructions.

**Reviewer walkthrough** — Enter €3,000 take-home pay, €2,000 fixed costs, 160 hours, 20 workdays and no commute. A €50 purchase should display one workday or 5% of monthly balance. Verify the popup calculator, a public sample listing, site pause, reverting replacement mode, and the settings language selector. Provide a stable review URL before submission.
