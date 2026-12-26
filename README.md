# ME · Prices in hours of work

ME shows how much work and travel it takes to pay for a purchase. A €60 purchase might cost **1d 2h**. Open the label to see the split between work and commuting and the share of your monthly spending money used by the purchase. Monthly subscriptions also show the yearly time commitment.

<table>
  <tr>
    <td align="center">
      <a href="me/media/amazon-product.jpeg"><img src="me/media/amazon-product.jpeg" width="287" alt="Amazon product page showing 3 months and 13 workdays beside the deal price"></a><br>
      Product page
    </td>
    <td align="center">
      <a href="me/media/amazon-grid.jpeg"><img src="me/media/amazon-grid.jpeg" width="281" alt="Amazon product grid with work time beside each price"></a><br>
      Compare prices
    </td>
    <td align="center">
      <a href="me/media/settings.png"><img src="me/media/settings.png" width="103" alt="ME settings with take-home pay and fixed costs hidden"></a><br>
      Settings
    </td>
  </tr>
</table>

Select a screenshot to view it at full size.

## Try ME without installing it

**[Open the live price playground →](https://elviin.github.io/me/)**

Enter a price or choose an example. Drag the padding, corner radius and opacity sliders to see the badge change, or try the same amount in seven languages. Click a badge to see the calculation.

The playground uses a sample budget and fixed exchange rates. It never reads or changes your extension settings. To use it offline, open [ME-playground.html](docs/ME-playground.html) on GitHub, click **Download raw file**, then open the downloaded file in your browser.

## Chrome Web Store

The first store build is being prepared for free, unlisted testing. There is no official install link here yet. The candidate uses browser-local storage only. You can try the [playground](https://elviin.github.io/me/) now or install the manual preview below.

Read the [privacy policy](https://elviin.github.io/me/privacy/) or [test an installed 0.2.0 build](https://elviin.github.io/me/review/). The sample shop has no built-in scanner. The older manual preview may skip it.

## Install on desktop Chrome or Edge

### Manual installation from GitHub Releases

**[Download ME v0.1.0 for Chrome and Edge (ZIP)](https://github.com/elviin/me/releases/download/v0.1.0/ME-extension.zip)**

Use the link above to install ME without a browser store or build step. GitHub’s **Code → Download ZIP** contains the source code.

1. Extract the ZIP into a folder you’ll keep, such as `Documents/ME`. Chrome and Edge load the extension from this folder.
2. In the address bar, enter `chrome://extensions` for Chrome or `edge://extensions` for Edge.
3. Turn on **Developer mode** and click **Load unpacked**. Select the extracted folder containing `manifest.json`.
4. Open the puzzle-piece menu in the toolbar, select **ME** and choose **Set up ME**. Enter your monthly budget and work schedule, then save.
5. Reload any open shopping tabs. Look for an ME badge beside a price.

ME needs access to shopping pages to find prices. By default, it runs on all websites the browser allows. Choose **Only allowed sites** in settings to limit where badges appear. **Standard** saves your budget in this browser profile. The optional macOS Keychain helper is separate. See [Privacy and storage](#privacy-and-storage).

**Updates are manual.** Extract the newer ZIP, replace the files in the same folder, then click **Reload** on ME’s card on the extensions page. Refresh your shopping tabs.

## Using ME

Use the toolbar popup to pause ME everywhere, pause a single site or enter a price in the calculator. Pausing removes the labels immediately.

ME follows the browser language by default. Choose English, Czech, German, French, Simplified Chinese, Spanish or Arabic under **Language** in settings. This updates open shopping tabs immediately and leaves your budget and currency unchanged. Unsupported browser languages fall back to English. The browser manages the extension listing language and iOS uses the device language for the welcome screen.

The eye button beside each amount lets you show or hide it independently. Reveal both amounts to see the hourly rate, balance and sample price. The amounts hide again after 30 seconds, when you save or when you switch tabs. Shopping pages and the popup still display estimates.

Under **Price badge**, choose **Work time** (the default) or **% of balance**. With €1,000 available after fixed costs, a €50 purchase shows **5%**. The badge shows one value at a time. Open the breakdown to see both.

When a shop crosses out a former price, ME crosses out its time or percentage too. This also works when you replace prices with badges. The breakdown stays readable.

ME normally keeps the shop’s price visible and can put the badge on a second line in narrow cards. Turn on **Replace original price** to hide recognized amounts and show only the badge. This changes the display while ME is active. The shop still has the original price. Switch off replacement or pause ME to restore it.

Choose a font, size and background colour. Turn off **Show app icon** for a text-only badge in either mode. **Auto** uses 12 px text and smaller type in tight spaces. Choose a fixed size from 10 to 18 px for more control.

**Background opacity** ranges from 0% (transparent) to 100% (solid). The text and ME icon stay fully visible. **Text color** defaults to Auto, which follows the system theme for Mint and picks light or dark text for other backgrounds. Choose **Custom** to set your own colour for the text and icon. With a transparent background, check the contrast on the sites you use.

Drag **Badge padding** to change the space around the text and icon. The preview updates as you drag. At 100% the badge has its original spacing. At 0% there’s no extra padding, and 200% doubles it. ME limits padding in tight spaces to keep badges from getting clipped.

Use **Corner radius** to adjust the badge from square corners (0 px) to a pill shape (20 px). The default is 9 px. Changing the radius leaves the badge size and padding unchanged.

The example uses a fixed value so you can preview the style while keeping your finances hidden. Save to apply it to open shopping tabs.

## Build from source

Use Node.js 22 or newer and npm. From the repository root, run

```sh
cd me
npm ci
npm run build
```

### Chrome and Microsoft Edge on desktop

Follow the [desktop installation steps](#install-on-desktop-chrome-or-edge) starting at step 2. Select `me/distribution` when you click **Load unpacked**.

This is a Manifest V3 development build. Chrome for Android [doesn’t support installing extensions](https://support.google.com/chrome_webstore/answer/1698338?hl=en).

For the Chrome upload ZIP, run `npm run package:chrome` from `me/` with Python 3 available. This separate output goes to `me/release/`. See the [release guide](me/RELEASE.md) and [Chrome submission checklist](store/chrome/release-checklist.md). Safari needs its own native app and cannot install either desktop ZIP.

### Safari on iPhone and iPad

On macOS with Xcode and an iOS Simulator runtime, run the following from `me/`.

```sh
npm run build:ios
open ios/generated/ME/ME.xcodeproj
```

The [Safari web extension packager](https://developer.apple.com/documentation/safariservices/packaging-a-web-extension-for-safari) creates an iOS host referencing the same built files. Choose the **ME** scheme and an iPhone or iPad simulator, then run. In Settings, find Safari → Extensions and enable ME. Open a shop in Safari, allow website access and choose ME from the page menu.

The generated Xcode project is local build output. Edit the shared extension in `me/source` and the iOS welcome screen in `me/safari`. Rebuild after edits. If files are added or renamed, regenerate the project in a fresh output directory so Xcode references the new files. For a physical device or store submission, configure your signing team and unique bundle identifiers for both targets. The simulator build is unsigned.

<img src="me/media/iphone.png" alt="ME setup on an iPhone simulator" width="270">

## How the estimate works

- Start with take-home pay minus fixed monthly costs. The two values use your income currency.
- Add paid work time and the round-trip travel time for the days you actually commute. For remote work enter zero commute days.
- Convert a price into the income currency, divide it by the remaining monthly money and multiply by the total time. Round once to the nearest minute. A positive purchase under half a minute displays as **&lt;1 min**.

For example, €3,000 take-home pay less €2,000 fixed costs leaves €1,000. With 160 work hours and ten 30-minute round trips, €60 represents 6% of 165 hours. That’s 9h 36m working and 18m traveling. Over 20 workdays, a typical day takes 8h 15m including travel. ME rounds the 9h 54m total to **1d 2h** on the badge. If fixed costs consume all take-home pay, ME suppresses estimates.

Larger estimates use workdays, work months and years of 12 work months. The total, work and commute estimates use the same average workday and round independently, so the displayed parts may not add up exactly. Set **Workdays per month** independently of **Commute days**. Older profiles default to 20 workdays or the number of commute days, whichever is higher. Legacy EUR profiles keep their assumption of 20 round trips. Settings carry over when the browser preserves the same extension identity and local storage.

## Currencies and detection

ME supports 30 currency codes including EUR, USD, GBP, CZK, PLN, CHF, JPY and INR. The background worker checks [Frankfurter’s ECB feed](https://frankfurter.dev/) on demand, reusing a successful response for six hours. [ECB reference rates](https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html) normally update on working days. The displayed date is the publication date. Card fees, spreads and intraday movement can change the final amount.

Prices in your income currency appear without looking up exchange rates. The first foreign price on a page or in the toolbar calculator triggers a lookup. ME shares one request across tabs and calculates each conversion factor once per page and rate table. A usable cached table remains available during refresh.

After a failed request, ME retries on the next use after an hour. It accepts a cached table up to seven days old. Missing rates suppress affected conversions. Prices in the income currency still work offline.

For prices such as **19 998,-** without a currency symbol, ME uses CZK when the shop declares CZK in its price metadata or when the site uses a `.cz` domain and provides no currency. Explicit currency symbols and codes take precedence over the domain.

ME recognizes currency codes, common symbols and some structured price markup. Choose the meaning of a bare dollar sign or skip it. ME expands amounts such as **€2K**, **2,5 tis. Kč** and **US$64.6 billion** before converting them to work time. A currency is still required, so **2K reviews** gets no badge.

ME reads common scale words in English, Czech, German, French, Spanish, Chinese and Arabic. For ambiguous terms it uses the nearest HTML language tag. For example, English **billion** means a thousand million and German **Billion** means a million million. Without a language tag ME interprets **billion** in English. Changing the extension language only changes how the result is displayed.

ME can combine nearby price fragments, including a separate currency symbol, a decimal separator and superscript cents. It also reads some animated digits and prices inside open web components. For an explicit range such as **EUR 949,99 bis EUR 1.389,99**, one badge shows both estimates.

ME keeps links and table cells separate. It skips plain numbers and ambiguous combinations of prices. Complex layouts, images, embedded frames and closed shadow trees can be missed. For prices inside links or buttons the label stays passive to preserve the original action. Use the popup calculator for these cases.

## Website access

ME always skips [its own GitHub repository](https://github.com/elviin/me), including its issues, pull requests, releases and raw files, and the [live playground](https://elviin.github.io/me/). This keeps the examples intact even when GitHub is on your allowed list. Your usual site rules apply to other repositories.

Choose **All sites except blocked sites** or **Only allowed sites** in settings. Add a hostname or paste a web address. ME stores only the exact hostname, so `shop.example.com` and `www.example.com` have separate rules. Switching modes preserves both lists. The toolbar’s site switch edits the active list. Changes apply immediately to open pages.

ME scans the main document of HTTP and HTTPS pages where the browser grants access. It also reads loan amounts and monthly payments in the Profin calculator embedded directly by Infina. The toolbar switch controls the Infina page and its calculator together. In **Only allowed sites** mode, allow the Infina hostname. In **All sites except blocked sites** mode, blocking either Infina or `embed.profin.at` disables the embedded badges.

Restrict website access in the browser for finer control. An in-app pause stops the annotations but does not revoke the browser permission.

## Privacy and storage

ME stores your settings, site lists and exchange rates in the local browser profile. By default this includes take-home pay and fixed costs. There is no account, analytics or browser sync. The rate request uses a fixed public URL without cookies, a referrer, your budget, prices or shopping URLs. As with other web requests the rate service can see your IP address.

The Chrome Web Store candidate supports Standard only. It never imports Apple Keychain amounts. If a protected record is present, use the original installation to manage it. Separate extension IDs have separate storage.

In development builds with native support, choose a mode under **Store take-home pay and fixed costs** and save.

- **Standard** stores amounts locally in the browser profile. Masking protects the screen only.
- **Secure** stores amounts in Apple Keychain. ME reads them automatically to calculate the rate.
- **Private** stores amounts and the calculated hourly rate in separate Keychain entries. ME can read the rate automatically. Unlocking the amounts, saving the private budget or moving it to another mode requires device authentication. Locking clears the amounts from the form and discards unsaved budget edits. Badge settings can be changed while locked.

On **iPhone and iPad**, the Safari extension includes the driver. Private amounts require a device passcode and a device-only Keychain item with user presence. On **macOS**, the helper checks [device owner authentication](https://developer.apple.com/documentation/localauthentication/lapolicy/deviceownerauthentication) before it reads or writes Private amounts. This check is enforced by the helper. The [macOS login Keychain](https://developer.apple.com/documentation/technotes/tn3137-on-mac-keychains) entry itself has no additional biometric requirement. Other desktop platforms use Standard.

For stable Chrome or Edge on macOS, install or update the helper before using Private. With Xcode installed, run the command shown in settings from the repository’s `me/` folder. Replace `EXTENSION_ID` in `npm run install:keychain -- EXTENSION_ID chrome` with ME’s ID. For Edge, use `edge` as the last argument. Grant native messaging access when saving. The helper is separate from the desktop ZIP.

ME verifies a new Keychain item before replacing the locally stored amounts with a reference. If the vault is unavailable, ME skips estimates and keeps the selected storage mode. To switch back, choose local storage and save while Keychain is available. Do this before uninstalling to remove the referenced item. Uninstalling directly can leave an item in Keychain. Migration cannot erase old backups.

ME’s content script receives a derived rate and schedule information for calculations. It does not need your income or fixed costs. The rate and schedule together reveal your disposable monthly balance. Someone who sees a price with a time or percentage can also infer the rate or balance. Pause ME from the toolbar before sharing your screen if that matters to you.

## Development

### How the parts fit together

- [The content script](me/source/content_script.js) connects browser messages to [the scanner](me/source/scanner.js). The offline playground calls the same scanner with sample data.
- [Price parsing](me/source/prices.js) works on plain text. [Price fragments](me/source/price-parts.js) combine nearby DOM nodes. Keep exceptions for specific shop markup in [shop-markup.js](me/source/shop-markup.js).
- [The model](me/source/model.js) calculates work time and the share of the monthly balance. [Placement](me/source/placement.js) manages layout and restores the original price. [Appearance](me/source/appearance.js) supplies the badge styles and settings controls.
- [The background worker](me/source/background.js) loads the derived plan from [the profile store](me/source/vault.js). Changes to [exchange rates](me/source/rates.js) can update open tabs without another vault read.

### Price playground

From `me/`, run `npm run playground` to rebuild `../docs/ME-playground.html` after changing the playground or the code it bundles. Commit the updated file with the source changes. GitHub Pages publishes `/docs` from `master`. The browser suite checks that the live demo and offline download share the same current build.

To try the same examples with your installed extension, run `npm run playground:serve` and open [the local playground](http://127.0.0.1:4173/). Enable ME for the site and use your extension settings. Stop the local server with Ctrl+C.

### Tests

From `me/`, run

```sh
npm test
npx playwright install chromium
npm run test:browser
```

The Node suite covers budget math, workday formatting, legacy preferences, parsing, currency conversion, offline behavior, site rules and vault migration. Playwright loads the built extension into a fresh Chromium profile with a simulated store and a fixed exchange rate. It checks setup, a narrow screen, dynamic prices, site and global switches, checkout inputs, Amazon prices, CHECK24 bars and narrow shopping cards. Screenshots go to `me/test-results/`.

The [GitHub Actions workflow](.github/workflows/extension.yml) runs `npm run check:release`, including both suites and tests of the extracted Chrome ZIP. See [Contributing](CONTRIBUTING.md) and the [changelog](CHANGELOG.md).

The shared catalogs in `me/source/locales` supply interface text, manifest translations and the localized iOS resources. Preserve placeholders such as `{amount}` and the plural categories for each language. Tests check catalog completeness, language changes, right-to-left layout and listings that become visible after a dialog closes.

The storage interface in `source/vault.js` accepts drivers with `read`, `write` and `remove` operations. Private adds `rate`. Both Apple transports share `native/Keychain.swift`. Browser tests simulate native authentication responses and verify locking, cancellation and clearing the form. To test Secure mode with a temporary synthetic macOS Keychain record, run

```sh
mkdir -p test-results
xcrun swiftc native/Keychain.swift test/KeychainCheck.swift -o test-results/me-keychain-check
./test-results/me-keychain-check
```

See the [icon replacement prompt](me/ICON-PROMPT.md) for asset sizes. Run `node scripts/icons.js` to regenerate extension, toolbar and iOS icons from the same ME wordmark used in headers and badges. The extension ships no runtime npm dependencies.

The existing [MIT license notice](me/source/LICENSE) credits Giovinazzo Kevin and ships in the extension bundle.
