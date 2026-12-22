# Privacy practices for the Chrome package

Use [the privacy policy](https://elviin.github.io/me/privacy/) after it is live. Confirm the display name and contact path first. These are recommendations for the publisher, not signed certifications.

Google requires disclosure of [local processing too](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq). Compare the [published dashboard fields](https://developer.chrome.com/static/docs/webstore/cws-dashboard-privacy/image/screenshot-data-certifi-1955439870c37.png) with the live form. Use the single purpose and justifications in [permission-justifications.md](permission-justifications.md).

| Category | Suggested response | Scope and reason |
|---|---|---|
| Financial and payment information | Yes | Locally entered income, expenses, budget, derived spending rate, and prices. No card numbers, bank connection, purchase history database or payment processing. |
| Website content | Yes | Local processing of text, pricing metadata and DOM changes on permitted sites. No page content uploaded. |
| Web history | Yes, conservatively | Checks current addresses and frame origins locally, remembers user-selected exact hostnames. No history API, dated visit log or transmission of visited URLs. |
| Location | Yes, conservatively for IP | Google includes IP address. Frankfurter and network providers see the source IP of a rates request. No GPS, location permission, IP lookup or location tracking. |
| User activity | No | No tracking of clicks, keys, scrolling, mouse position or network activity. UI events operate controls. The observer follows DOM updates to detect prices. |
| Personally identifiable information | No targeted collection | No identity, email, address or ID fields. Connection IP is addressed above. |
| Health information | No targeted collection | No health profile, inference or medical purpose. |
| Authentication information | No | No login, tokens or passwords. No helper or Keychain permission. |
| Personal communications | No targeted collection | No messaging integration or message history. |

**Scope to verify.** An enabled page may itself contain sensitive text, including a webmail message, an account page or health information. The general scanner examines page text to find prices, even outside retail websites. It skips common editing controls. It does not classify, persist or send such passages. Revisit the last four answers if the live form treats incidental local page content as separate categories. Do not equate a lack of a backend with a lack of data handling.

## Data flow and limits

- Settings and popup use [local profiles](../../me/source/vault.js). The [worker](../../me/source/background.js) restricts local storage access on Chrome and returns only a derived plan, appearance, language and public rates to enabled pages. Local storage adds no ME password or encryption. Anyone with profile access may read the budget.
- The [scanner](../../me/source/scanner.js) runs in an isolated content script, modifies the shared DOM and follows price updates. A page can notice these changes. Visible estimates may reveal the spending rate or remaining balance. Screen masking does not protect the derived amounts.
- [Rates](../../me/source/rates.js) use HTTPS GET to `https://api.frankfurter.dev/v2/rates?providers=ecb` on demand for enabled pages or the configured calculator. The successful cache lasts six hours, failures back off for an hour, quotes over seven days old are ignored. Old cached rows may remain until replaced. [Frankfurter’s FAQ](https://frankfurter.dev/) describes no routine request logs, possible IP logging for malformed requests and Cloudflare processing for caching and protection, possibly outside the EU. Verify again at submission. Its mobile store advice does not decide the Chrome disclosure. GitHub receives ordinary requests when users visit support, policy or demo pages.
- Edit the budget or site lists to overwrite or remove entries. Uninstall to remove the Chrome extension’s local data. Backups and separately installed builds are independent. No analytics, sync, advertising, data broker, credit scoring or human review of budgets.

## Publisher review

Check the [disclosure rules](https://developer.chrome.com/docs/webstore/program-policies/disclosure-requirements), [Limited Use policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use) and [handling requirements](https://developer.chrome.com/docs/webstore/program-policies/data-handling). The policy includes a Limited Use statement one click from the homepage. Verify no sale, unrelated transfer or use for creditworthiness or lending before personally certifying the form. Review any future new use or recipient before release, including whether additional in-product consent is necessary.
