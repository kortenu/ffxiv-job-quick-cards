# FFXIV Job Quick Cards

A searchable quick-reference for FFXIV jobs. The site is a self-contained `index.html` and can also be opened locally.

Click a job card or its “Detailed rotation & play guide” button to open an accessible modal with the quick card, action-icon glossary, level-aware notes, and source caveats. Crafter and gatherer modals also show leveling routes, unlock requirements, collectables, and weekly Custom Delivery limits based on the synced job level. Combat-job modals include separate Quick card & PvE and PvP tabs; PvP guides show job-specific action sequences, burst windows, and links to the official action guide. Search matches detailed guide text.

The Character level sync panel uses the project’s shared [Cloudflare Worker](worker/README.md) automatically, so visitors do not need to deploy or configure one. Each browser saves its Lodestone profile link and last-synced levels locally. All callers share the Worker’s per-character-and-region limit of 24 refreshes in any 24 hours. The sample Ira Moonshield profile is not refreshed automatically; choose a Lodestone profile to enable automatic refresh. Rotation explanations, leveling routes, and patch notes are curated separately and do not update automatically. Check in-game tooltips when level sync changes action availability.

PvE action icon images are embedded in the HTML and sourced from FFXIV game assets through XIVAPI. PvP action-sequence icons load from the official Square Enix job-guide image CDN, with action names remaining visible if an icon cannot load. Rotation/source notes and patch caveats are included on the cards.

## FFXIV materials and monetization

This community guide includes FFXIV action icons and game terminology. The footer displays the required `© SQUARE ENIX` notice, identifies the app as unofficial, and links to the [North American Materials Usage Policy](https://support.na.square-enix.com/rule.php?id=5382&la=1&tag=authc). The policy is revocable and applies to North American accounts; check the policy for your account's region. Do not use official logos, make excessive edits to game materials, or ignore a Square Enix removal request.

Under the current North American policy, use of FFXIV materials is non-commercial. Do not add a tip jar, paid features, advertising, sponsorships, or other revenue to this app unless Square Enix gives written permission. The policy's stated revenue exceptions concern platform partner programs for content on platforms such as YouTube/Twitch and corporate revenue from streaming or posting gameplay; they do not authorize monetizing this standalone guide. A separate, genuinely unrelated project using only your own materials may be explored independently, but do not use it to route payment for this app or its FFXIV content without first obtaining qualified legal advice or Square Enix's written approval. Keep this guide and its core resources free.
