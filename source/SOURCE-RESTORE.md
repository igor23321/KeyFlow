# Working with the readable source

This tree contains the original editable source from the release published on 30 December 2026, including the main application source, tests, original HTML/CSS, and build scripts. The source matches the production release artifacts; the six SHA-256 values checked in the production GitHub Pages workflow were reproduced from the author's source export. Large generated packages, media assets, and model weights are not repeated here.

## Reproduce the full local release

Use Node.js 24 and Python 3. From this source directory, pass the path to the parent repository checkout containing the existing deployment archives:

```sh
python3 tools/restore_release_assets.py --archive-dir ..
python3 tools/fetch_zipformer_assets.py
npm ci
npm test
npm run build
npm run dev
```

The first command verifies the existing seven base shards combined into the canonical base archive and all six release overlays before extracting only missing runtime files. It does not overwrite your editable source. The second command downloads the pinned optional ASR model and dependencies at build time and separately verifies their checksums before packaging them into `dist/speech/zip-v1/`. Microphone access only works through localhost or secure HTTPS. No app API keys or external inference service is required. Audio, profile and study progress remain local to the visitor's browser.

The pre-existing production workflow, deployment path and binary archives have not been changed. The `dist` copied at the first step is the published bundle; after editing any readable JS sources run `npm run build` again. The production-local launchers `START.cmd`, `start.py`, and `start.mjs` expect the browser preview assets to be present in `dist`, and may be used for a restored desktop distribution; for development use `npm run dev` directly.

Separate licenses and attribution apply to restored assets and dictionary data (see `LICENSE-SCOPE.md` and `licenses/`).
