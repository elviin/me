# Dashboard permission explanations

For the Chrome-only MV3 package. Use the corresponding paragraphs for any host fields Chrome groups together. Confirm the uploaded manifest against [Google’s privacy fields](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy).

## Single purpose

ME helps people compare prices by estimating the work and commuting time or share of available monthly income each purchase represents after fixed expenses.

## storage

Remember the budget and schedule that the user enters, language and badge preferences, enabled state, exact site rules and cached public exchange rates across browser restarts. ME uses chrome.storage.local and restricts access to trusted extension contexts. The content script receives a derived calculation plan rather than the two original amounts.

## Website access on http://*/* and https://*/*

People shop on arbitrary websites, including local shops and comparison sites. ME must read rendered text and price markup, observe price changes and add or replace price labels without a separate click on every page. An active-tab grant alone would require a click on each new page. The default script runs in the main document at document idle. Users can restrict sites in Chrome, allow only selected hostnames, or pause labels globally or per site. ME checks addresses locally and keeps no visit log.

## Embedded calculator on https://embed.profin.at/kreditvergleich/*

A loan amount and monthly repayment may be rendered in a separate document. The general script excludes this path. A second static rule uses all_frames only for the specified HTTPS path. For embedded frames the script requires one ancestor and the worker requires a direct parent origin of https://www.infina.at or https://infina.at. Site preferences apply to the parent. There is no general all-frame scan. The calculator estimates time for displayed prices and does not evaluate borrowers.

## https://api.frankfurter.dev/*

The service worker fetches one fixed public ECB rates table to convert foreign prices to the budget currency. No account or API key. It sends no user-selected currency, amount, page address or browsing record. It omits credentials and the referrer. The rate provider receives normal network metadata including the IP address.

## Remote code

Answer **No**. All executable code and extension assets are packaged. The only programmatic network request retrieves JSON which is validated as dated numeric quotes. The policy link opens a separate web page. The demo and review pages are outside the ZIP.

## Audit notes

There is no nativeMessaging, history, tabs, scripting, activeTab, cookies, geolocation, webRequest or unlimitedStorage grant. Querying tab IDs, relaying extension messages and opening the settings tab need no access to restricted tab fields. The browser manages the action, worker and options page. The program does not load external scripts. Review [minimum access](https://developer.chrome.com/docs/webstore/program-policies/permissions) before adding any new permission.
