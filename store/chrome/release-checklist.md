# First Chrome submission

## Before uploading

- [ ] Review the [program policies](https://developer.chrome.com/docs/webstore/program-policies), [registration](https://developer.chrome.com/docs/webstore/register) and [account setup](https://developer.chrome.com/docs/webstore/set-up-account). Check for an existing item. Register personally, review the agreement and fee, enable two-step verification and verify the publisher identity and support email.
- [ ] Decide trader status personally using [Google’s FAQ](https://developer.chrome.com/docs/webstore/program-policies/trader-verification-faq). Non-trader appears consistent with the stated private, non-professional activity. Review the actual activity and jurisdiction before declaring. Confirm whether any additional legal identity or private contact details must be included in the policy. The policy names Vladimir Cortes Slavik as the publisher and links to the public issue tracker for support.
- [ ] Approve the wording, translations, effective date, retention and third-party handling. Verify rights to the ME wordmark, original sample artwork and name. The existing [MIT notice](../../me/source/LICENSE) credits Giovinazzo Kevin and ships unchanged. Review [ECB data attribution and reuse](https://www.ecb.europa.eu/services/disclaimer/html/index.en.html) and the [Frankfurter service](https://frankfurter.dev/) for the intended distribution.
- [ ] After approval and merge to master, verify [homepage](https://elviin.github.io/me/), [privacy](https://elviin.github.io/me/privacy/), [review shop](https://elviin.github.io/me/review/) and [support](https://github.com/elviin/me/issues) while signed out. Test the shop with the installed package and check the privacy link in settings and the playground. Do not submit while Pages is stale or unreachable.
- [ ] Run [release checks](../../me/RELEASE.md) on the final commit, verify the SHA-256 and test [the walkthrough](reviewer-instructions.md) in current desktop Chrome. Keep the commit, ZIP, digest and screenshots together. If using a CI download, unpack the Actions artifact wrapper first.

## Dashboard

- [ ] Follow [upload instructions](https://developer.chrome.com/docs/webstore/publish). Upload only ME-chrome-0.2.0.zip. Record the assigned item ID for later updates. No signing key, helper, source archive or checksum file goes into the upload.
- [ ] Check [listing copy and images](listing.md) in each locale, category Shopping, homepage, privacy and support URLs. Use English images as the default. Review audience and content declarations. Use [reviewer instructions](reviewer-instructions.md) in Test instructions.
- [ ] Review [permissions](permission-justifications.md) and [privacy answers](privacy-disclosures.md) against the actual dashboard. Confirm no remote code, limited use and all required declarations personally.
- [ ] Choose free and **Unlisted** under [Distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution). Anyone with the URL can install. Confirm territories. For controlled timing disable automatic publication after review and monitor any deadline in the dashboard.
- [ ] Submit only with publisher approval. Test the approved store installation, update flow, site access prompts and rate availability with early adopters. Then decide whether to change this same item to Public and resubmit if required. Add a verified public install link to the README only after the listing is available.

## Release risks

Broad website access and financial data handling may require extra review. Explain the calculator frame explicitly. A missing policy, undisclosed local data, stale screenshots, unclear publisher contact or unreachable test page can block approval. Rate availability and third-party page changes affect detection. The Chrome package cannot unlock old vaults. Do not replace a helper-enabled listing with this build. For a corrective update prepare a higher version and run checks again.
