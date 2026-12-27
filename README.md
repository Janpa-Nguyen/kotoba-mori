# Kotoba Mori

**Canonical live site:** [kotoba-mori.vercel.app](https://kotoba-mori.vercel.app)

This is the public source snapshot associated with the independently verified **V266** packed release (site display: Kotoba Mori v24.3). The public repo includes ordinary study, OCR and transcription frontend source, API service source and license notices. See [release/v266-manifest.json](release/v266-manifest.json) for the exact SHA-256 and byte count of every file in the verified packed release, with per-file inclusion status and public-source hashes. The packed-output subtree and the complete owner-held stage directory have different hashes: the latter also contains three private non-output metadata/receipt files that are not part of this repository or reconstructed output. The manifest labels both scopes separately.

This repository is not the full prebuilt Production deploy. Sensitive operational diagnostics, owner-specific deployment/binding pins, actual Firebase configuration, benchmark/user media, model/worker/vendor binaries, generated audio and installed dependencies are intentionally not published. Files marked redacted-template retain ordinary code but placeholder/remove private operational pins; they cannot authorize privileged actions. Files marked owner-controlled-release must be supplied from an authorized owner-held release input. No credentials are stored here.

## Verify and reproduce

- Verify the public source snapshot locally or in CI: python scripts/verify_release_snapshot.py --verify-repo
- With the authorized V266 Vercel Build Output directory containing static/, functions/ and config.json, verify all exact release hashes: python scripts/verify_release_snapshot.py --verify-pack PATH_TO_OWNER_RELEASE_OUTPUT
- To reconstruct the exact packed release from the public first-party source plus owner-supplied private inputs, with no network access: python scripts/verify_release_snapshot.py --materialize PATH_TO_OWNER_RELEASE_OUTPUT --output NEW_OUTPUT_DIRECTORY. The script verifies the inputs, uses committed source for exact included files, uses pinned owner inputs for excluded/redacted ones, and refuses an existing destination. The resulting output must match the manifest. The actual provider environment and identity settings remain outside this repository.

- The four files in `sdk-source/firebase-auth/` are the public first-party SDK build recipe. For an optional rebuild, copy them to a separate build directory, run `npm ci --ignore-scripts --legacy-peer-deps`, then `node bundle.mjs NEW_OUTPUT_FILE`. The pinned package lock and manifest identify the exact generated SDK bytes; no project configuration or credential is required. The generated SDK itself remains an owner-controlled release input. Normal CI does not download packages.

The previously tracked launcher, old tests, documents and package-release script are historical. A legacy release or GitHub Pages deployment must be explicitly selected through the manual GitHub Actions workflow; a normal main push only verifies this source snapshot. Vercel Production is managed separately; updating the GitHub source does not itself deploy Vercel or API services.

OCR and transcription local interfaces remain available; online provider access is subject to the deployed server's authorization, consent and provider terms. The GitHub source snapshot does not grant provider access.
