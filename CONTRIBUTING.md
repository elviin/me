# Contributing to ME

Branch from `master`. Keep changes focused. Use public product examples and fictional finances. For a missed price, file a [shopping page report](https://github.com/elviin/me/issues/new?template=shopping-page.yml). Remove tracking parameters, account details and private markup.

From `me/`, run `npm ci`, `npx playwright install chromium`, then `npm run check:release`. See [release prerequisites](me/RELEASE.md). Tests exercise a fresh Chromium profile with controlled fixtures. Include a small markup regression test for new price formats. Prefer general parsing rules and isolate vendor markup in `shop-markup.js`.

Edit the seven locale catalogs together. Run `npm run playground` after changing the example or shared scanner. Check that the generated HTML changed as expected. Run `npm run assets:chrome` on macOS to refresh listing images when the UI changes and review the PNGs before committing them. Never use your own budget for screenshots.

For changes to permissions, storage, network requests or page access, review the [policy](docs/privacy/index.html), [disclosures](store/chrome/privacy-disclosures.md) and [permission explanations](store/chrome/permission-justifications.md) together. Preserve the MIT notice and document asset origins. Submit a pull request with verification results. Do not commit credentials, local profiles, development builds or upload ZIPs.
