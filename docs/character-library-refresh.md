# Japanese character reference: monthly data refresh

The committed reference dataset is derived from KANJIDIC2 (EDRDG, CC BY-SA 4.0) and Unicode 18.0.0 Unihan/UCD (Unicode License V3). It covers the 13,108 characters in the pinned KANJIDIC2 JIS snapshot and 763 assigned kana-related Unicode scalars, not every Han character globally. KanjiVG stroke/component files carry their own CC BY-SA 3.0 notices; font files retain their respective OFL notices.

At least monthly, review the official [KANJIDIC2 release](https://www.edrdg.org/kanjidic/kanjidic2.xml.gz) and [licence](https://www.edrdg.org/edrdg/licence.html). The exact source URLs, filenames, versions, sizes and SHA-256 hashes for the current release are in `dist/assets/character-library/v1/manifest.json`. Obtain the official files into a separate local source directory; never publish the downloaded HTML, archives or unrelated content as part of the website. Check source versions, current licence and hashes. Use PowerShell 7:

```powershell
pwsh -NoProfile -File scripts/character-library/import-kanjidic.ps1 -SourceDirectory PATH_TO_VERIFIED_SOURCES -OutputDirectory NEW_REVIEW_DIRECTORY
pwsh -NoProfile -File scripts/character-library/import-kanjidic.ps1 -SourceDirectory PATH_TO_VERIFIED_SOURCES -OutputDirectory NEW_REVIEW_DIRECTORY -Verify
```

The importer refuses overwrite and verifies byte-identical output on the second command. The source version, output counts and hashes must be compared with the previous release; do not assume the old counts will stay fixed. If Unicode version or schema changes, review and update the importer first. The six generated files include a codepoint inventory for audit; publish only the five runtime files (manifest.json, kanjidic.json, kana-script.json, NOTICE.txt, UNICODE-LICENSE.txt). Do not copy raw source files into `dist`.

Before release, update the exact runtime manifest pin and count checks in character-library.js, validate raw codepoint identities, font and KanjiVG coverage against the new catalog, repin service-worker core assets, and run native UI/cache tests. Preserve separate source licenses and keep existing private provider inputs outside this repository. A stale or failed import does not replace the published dataset.


## Vietnamese reading supplement

The separate `vietnamese-readings.json` reference uses the explicit KANJIDIC2 `r_type=vietnam` readings, exact Thiều Chửu Hán–Việt readings, and a missing-only factual MIT list. See `VIETNAMESE-READINGS-NOTICE.txt` for pinned source files, provenance and licenses; existing Unihan Quốc ngữ readings stay distinct. This is not a full Vietnamese meaning translation.

After a dictionary refresh, keep the raw source snapshots outside the repository. Obtain the source files at the exact URLs/versions in the supplemental JSON: the KANJIDIC2 gzip, `TudienThienChuu.tab`, `TudienThienChuu.toml`, source `LICENSE`, and the Phong Phan files saved as `phong-hanviet.csv`, `phong-README.md`, `phong-LICENSE`. Check their source hashes and licenses. Use the pinned recipe with a NEW output folder:

```powershell
python scripts/character-library/build-vietnamese-readings.py --kanjidic PATH_TO_PINNED_KANJIDIC_GZ --catalog PATH_TO_GENERATED_KANJIDIC_JSON --sources PATH_TO_VERIFIED_SOURCES --out NEW_REVIEW_DIRECTORY
python scripts/character-library/build-vietnamese-readings.py --kanjidic PATH_TO_PINNED_KANJIDIC_GZ --catalog PATH_TO_GENERATED_KANJIDIC_JSON --sources PATH_TO_VERIFIED_SOURCES --out NEW_REVIEW_DIRECTORY --verify
```

The recipe pins the current source snapshot, base catalog, counts and the single attested 𠮟/叱 variant; when updating, review those exact pins and source counts first. Copy only the four generated runtime files from the verified output. Repin the library JavaScript and service-worker core, rerun exact-accent/Unicode/old-browser-cache tests, and retain all source notices. Do not infer missing readings or normalize raw glyph identities.


## Vietnamese meaning supplement

The separate `vietnamese-meanings.json` is a literal-preserving Japanese-kanji meaning supplement. It imports the explicitly CC0 Vietnamese meaning column of Dino Kids for 2,140 exact catalog glyphs (all 2,136 Jōyō), plus 247 nonoverlapping CC BY-SA 4.0 Kanji Key (orme-jp/jlpt-kanji) reference translations from English. The latter are not native-speaker reviewed. The full additional meaning of 並 is an individually translated, pinned KANJIDIC2 English gloss; the shorter Dino gloss remains present. Existing curated study meanings retain priority, English source senses are preserved, and missing Vietnamese meanings are not inferred. The overall derivative dataset uses CC BY-SA 4.0; see `VIETNAMESE-MEANINGS-NOTICE.txt` and `VI-MEANINGS-CC-BY-SA-4.0.txt`.

The pinned recipe obtains only the public source files from exact URLs and checks content length and SHA-256. Keep raw upstream data outside the repository. Use a new isolated output directory:

```powershell
python scripts/character-library/build-vietnamese-meanings.py --base dist/assets/character-library/v1/kanjidic.json --sources PATH_TO_VERIFIED_SOURCES --output NEW_REVIEW_DIRECTORY --download
python scripts/character-library/build-vietnamese-meanings.py --base dist/assets/character-library/v1/kanjidic.json --sources PATH_TO_VERIFIED_SOURCES --output NEW_REVIEW_DIRECTORY
```

The second command verifies exact byte-identical regeneration offline. For a future source refresh, carefully review updated licensing, content pins, raw Unicode identities, coverage and translation quality before adjusting the recipe. Copy only the three named generated runtime files; leave the source archives outside Git. Repin the library JavaScript and service-worker core, rerun meaningful translation, accent search, fallback and cache-transition tests. Do not label Hán–Việt readings as Vietnamese meanings or fabricate missing senses.
