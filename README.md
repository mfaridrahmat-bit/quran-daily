# Quran Daily

A small web app that shows one verse of the Quran each day: Arabic text (Uthmani script), a translation, and a recitation by Mishary Alafasy.

## Features

- **Verse of the day.** Every device shows the same verse on the same date. The sequence covers all 6,236 verses before any verse repeats.
- **Browse past days** with ‹ / ›.
- **Translations:** Malay (Basmeih, default), English (Saheeh International), Indonesian (Kemenag), Urdu (Jalandhry).
- **Tadabbur:** Tafsir Ibn Kathir (abridged) for each day's verse, in a collapsible panel. Shown in Malay where an AI translation exists in `tafsir-ms/` (see `tools/TRANSLATING.md`), with a switch to the English original; English otherwise.
- **Listen** to the recitation.
- **Save** verses to a list, and **share** or copy a verse.
- **Daily streak.** Mark today as read to build a streak.
- **Installable on a phone (PWA).** Verses you have already opened stay available offline.
- Light and dark themes follow the device setting.

Verse text, translations and audio come from the free [AlQuran Cloud API](https://alquran.cloud/api); the tafsir comes from the [Quran.com API](https://api-docs.quran.com/). Settings, saved verses and the streak are kept only in the browser on this device.

## Run locally

No build step is needed. Serve the folder with any static server:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Publish with GitHub Pages

In the repository, open **Settings → Pages** and choose **Deploy from a branch**, pick the branch, and set the folder to `/ (root)`. The app will be live at `https://<user>.github.io/quran-daily/`.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `style.css` | Styles (light/dark) |
| `app.js` | Verse selection, API calls, saved verses, streak |
| `sw.js` | Service worker that caches the app for offline use |
| `manifest.webmanifest`, `icon.svg` | Install metadata and icon |
