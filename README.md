# FFXIV Job Quick Cards

A searchable quick-reference for FFXIV jobs. The site is a self-contained `index.html` and can also be opened locally.

Click a job card or its “Detailed rotation & play guide” button to open an accessible modal with the quick card, action-icon glossary, level-aware notes, and source caveats. Search matches detailed guide text.

The Character level sync panel uses the project’s shared [Cloudflare Worker](worker/README.md) by default, so visitors do not need to deploy their own. Each browser saves its Lodestone profile link and last-synced levels locally. All callers share the Worker’s per-character-and-region limit of 24 refreshes in any 24 hours; players can enter their own Worker URL or leave the field blank and save to disable sync. The sample Ira Moonshield profile is not refreshed automatically; choose a Lodestone profile to enable automatic refresh. Rotation explanations and patch notes are curated separately and do not update automatically. Check in-game tooltips when level sync changes action availability.

Action icon images are embedded in the HTML and sourced from FFXIV game assets through XIVAPI. Rotation/source notes and patch caveats are included on the cards.
