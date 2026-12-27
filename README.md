# Kotoba Mori

**Canonical live site:** [kotoba-mori.vercel.app](https://kotoba-mori.vercel.app)

This public-source snapshot corresponds to the independently verified **V268** packed candidate; canonical deployment and activation are verified separately before publication (site display: Kotoba Mori v24.3). The public repo includes ordinary study, OCR and transcription frontend source, API service source and license notices. See [release/v268-manifest.json](release/v268-manifest.json) for the exact SHA-256 and byte count of every file in the verified packed release, with per-file inclusion status and public-source hashes. The packed-output subtree and the complete owner-held stage directory have different hashes: the latter also contains three private non-output metadata/receipt files that are not part of this repository or reconstructed output. The manifest labels both scopes separately.

This repository is not the full prebuilt Production deploy. Sensitive operational diagnostics, owner-specific deployment/binding pins, actual Firebase configuration, benchmark/user media, model/worker/vendor binaries, generated audio and installed dependencies are intentionally not published. Files marked redacted-template retain ordinary code but placeholder/remove private operational pins; they cannot authorize privileged actions. Files marked owner-controlled-release must be supplied from an authorized owner-held release input. No credentials are stored here.

The complete Japanese character-reference data, verified KanjiVG stroke/component shards and licensed lazy fonts are committed as public runtime assets, with their separate data/font notices. See [monthly source refresh](docs/character-library-refresh.md) and the pinned import recipe. The library does not turn the reference catalog into saved flashcards. The Vietnamese reading supplement retains source-labeled readings and a single explicit variant reference, uses accent-exact search, and leaves absent readings unavailable.

## Verify and reproduce

- Verify the public source snapshot locally or in CI: python scripts/verify_release_snapshot.py --verify-repo
- With the authorized V268 Vercel Build Output directory containing static/, functions/ and config.json, verify all exact release hashes: python scripts/verify_release_snapshot.py --verify-pack PATH_TO_OWNER_RELEASE_OUTPUT
- To reconstruct the exact packed release from the public first-party source plus owner-supplied private inputs, with no network access: python scripts/verify_release_snapshot.py --materialize PATH_TO_OWNER_RELEASE_OUTPUT --output NEW_OUTPUT_DIRECTORY. The script verifies the inputs, uses committed source for exact included files, uses pinned owner inputs for excluded/redacted ones, and refuses an existing destination. The resulting output must match the manifest. The actual provider environment and identity settings remain outside this repository.

- The four files in `sdk-source/firebase-auth/` are the public first-party SDK build recipe. For an optional rebuild, copy them to a separate build directory, run `npm ci --ignore-scripts --legacy-peer-deps`, then `node bundle.mjs NEW_OUTPUT_FILE`. The pinned package lock and manifest identify the exact generated SDK bytes; no project configuration or credential is required. The generated SDK itself remains an owner-controlled release input. Normal CI does not download packages.

The previously tracked launcher, old tests, documents and package-release script are historical. A legacy release or GitHub Pages deployment must be explicitly selected through the manual GitHub Actions workflow; a normal main push only verifies this source snapshot. Vercel Production is managed separately; updating the GitHub source does not itself deploy Vercel or API services.

OCR and transcription local interfaces remain available. Online OCR customer access uses the server-verified, owner-managed approved adult Vietnam cohort; there is no browser self-grant or automatic customer approval. Approved signed-in accounts use the explicit crop action; local OCR does not require provider access. The public source snapshot does not create grants or authorize any account.
