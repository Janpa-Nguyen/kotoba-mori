# Japanese character reference: monthly data refresh

The committed reference dataset is derived from KANJIDIC2 (EDRDG, CC BY-SA 4.0) and Unicode 18.0.0 Unihan/UCD (Unicode License V3). It covers the 13,108 characters in the pinned KANJIDIC2 JIS snapshot and 763 assigned kana-related Unicode scalars, not every Han character globally. KanjiVG stroke/component files carry their own CC BY-SA 3.0 notices; font files retain their respective OFL notices.

At least monthly, review the official [KANJIDIC2 release](https://www.edrdg.org/kanjidic/kanjidic2.xml.gz) and [licence](https://www.edrdg.org/edrdg/licence.html). The exact source URLs, filenames, versions, sizes and SHA-256 hashes for the current release are in `dist/assets/character-library/v1/manifest.json`. Obtain the official files into a separate local source directory; never publish the downloaded HTML, archives or unrelated content as part of the website. Check source versions, current licence and hashes. Use PowerShell 7:

```powershell
pwsh -NoProfile -File scripts/character-library/import-kanjidic.ps1 -SourceDirectory PATH_TO_VERIFIED_SOURCES -OutputDirectory NEW_REVIEW_DIRECTORY
pwsh -NoProfile -File scripts/character-library/import-kanjidic.ps1 -SourceDirectory PATH_TO_VERIFIED_SOURCES -OutputDirectory NEW_REVIEW_DIRECTORY -Verify
```

The importer refuses overwrite and verifies byte-identical output on the second command. The source version, output counts and hashes must be compared with the previous release; do not assume the old counts will stay fixed. If Unicode version or schema changes, review and update the importer first. The six generated files include a codepoint inventory for audit; publish only the five runtime files (manifest.json, kanjidic.json, kana-script.json, NOTICE.txt, UNICODE-LICENSE.txt). Do not copy raw source files into `dist`.

Before release, update the exact runtime manifest pin and count checks in character-library.js, validate raw codepoint identities, font and KanjiVG coverage against the new catalog, repin service-worker core assets, and run native UI/cache tests. Preserve separate source licenses and keep existing private provider inputs outside this repository. A stale or failed import does not replace the published dataset.
