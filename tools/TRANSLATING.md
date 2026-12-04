# Malay tafsir files (tafsir-ms/)

Each file `tafsir-ms/S_A.json` holds an AI translation into Bahasa Melayu of
Tafsir Ibn Kathir (abridged, English) for the verse S:A. The app shows it in the
Tadabbur panel when it exists and falls back to the English original otherwise.
Only the verse of each day is translated, not the whole tafsir.

## Keeping ahead (the weekly job)

```sh
python3 tools/upcoming.py 21 YYYY-MM-DD        # today in Asia/Kuala_Lumpur
```

For every verse listed that has no `tafsir-ms/S_A.json` yet:

```sh
python3 tools/tafsir_ms.py prep S:A /tmp/tafsir-work
# write /tmp/tafsir-work/S_A.ms.txt (rules below)
python3 tools/tafsir_ms.py build S:A /tmp/tafsir-work
```

Commit only the new `tafsir-ms/*.json` files and push to `main`.

## Translation rules

- Translate every `### n` paragraph from `S_A.src.txt`; skip the ones marked `AR`.
  Keep the `### n` headings exactly so `build` can match them.
- Keep every `[[k]]` marker in place. Each one stands for Arabic text (often ﷺ).
  Never type Arabic yourself; `build` restores it from the source and fails if a
  marker is missing.
- Translate faithfully. Do not add commentary, rulings or opinions, and do not
  drop isnad chains, narrator names or hadith references.
- Quran verses quoted in English: render their meaning in standard Malay in the
  register of Tafsir Pimpinan Ar-Rahman (Basmeih), keeping the (S:A) references.
- Use established Malay Islamic terms: Allah berfirman, Rasulullah ﷺ bersabda,
  diriwayatkan oleh, solat, zakat, takwa, tauhid, syirik, musyrik, kafir, Hari
  Kiamat, Syurga, Neraka, ayat, surah, hadis sahih, Ahlus Sunnah wal Jamaah.
  Names in Malay spelling: Ibn 'Abbas, Abu Hurairah, 'Aisyah, Ath-Thauri,
  At-Tirmizi, Ibn Jarir.
- Keep transliterated Arabic words the source explains (e.g. wasilah, kuwwirat)
  and italic-free; give the Malay meaning where the source does.
- Section headings (short lines without end punctuation) stay short headings.
