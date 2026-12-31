# FFXIV Job Quick Cards

A searchable quick-reference for FFXIV jobs. The site is a self-contained `index.html` and can also be opened locally.

Click a job card or its “Detailed rotation & play guide” button to open an accessible modal with the quick card, action-icon glossary, level-aware notes, and source caveats. Search matches detailed guide text.

The Character level sync panel saves a public Lodestone profile link and the last-synced levels in that browser’s local storage. Automatic level refresh requires deploying the optional [Cloudflare Worker](worker/README.md) and entering its URL. The default link is Ira Moonshield’s public Lodestone profile; each player can replace it. Rotation explanations and patch notes are curated separately and do not update automatically. Check in-game tooltips when level sync changes action availability.

Action icon images are embedded in the HTML and sourced from FFXIV game assets through XIVAPI. Rotation/source notes and patch caveats are included on the cards.
