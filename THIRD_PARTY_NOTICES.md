# Third-party notices and scope

The root MIT license applies only to original KeyFlow software and documentation. Historical archives and generated builds contain third-party code and data under their own respective licenses; MIT does not replace them. The original build notices are reproduced without modification in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

| Component | License and provenance |
| --- | --- |
| Vosk speech recognition and small Mandarin model | Apache-2.0; [Alpha Cephei](https://alphacephei.com/vosk/), `vosk-model-small-cn-0.22`, `vosk-browser` 0.0.8 by ccoreilly, modified for local Blob and end-of-stream handling. See [the complete upstream NOTICE](VOSK_BROWSER_NOTICE.txt) for bundled native libraries. |
| Zipformer / icefall streaming WenetSpeech model | Apache-2.0; [pkufool model](https://huggingface.co/pkufool/icefall-asr-zipformer-streaming-wenetspeech-20230615), revision `25585345e5c2d0e243996d99162b453905d3738d`. |
| sherpa-onnx | Apache-2.0; [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) 1.12.25; browser host modified by KeyFlow for MEMFS, WASM unchanged. |
| path-browserify | MIT; version 1.0.1, original terms in the build. |
| pinyin-pro | MIT; [upstream](https://github.com/zh-lx/pinyin-pro). |
| Lucide and Feather icons | ISC / MIT; [upstream](https://lucide.dev/). |
| Manrope font | SIL Open Font License 1.1; original font notices in the build. |
| Kokoro Mandarin models | Apache-2.0; [hexgrad](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh), [ONNX conversion](https://huggingface.co/onnx-community/Kokoro-82M-v1.1-zh-ONNX), with Misaki 0.9.4 for phonemization of prerecorded examples. |
| Optional neural-synthesis experiment | Upstream Kokoro-JS and Transformers.js Apache-2.0, ONNX Runtime MIT, optional eSpeak NG GPLv3+ on-demand rather than shipped; see build notice. |
| Adapted Chinese–Russian dictionary | CC BY-SA 4.0, Russian Wiktionary via Kaikki/Wiktextract; [exact attribution and changes](LEXICON_CREDITS.txt), [license](https://creativecommons.org/licenses/by-sa/4.0/). |

Dependency versions are locked by the package-lock file. Refer to upstream licenses for additional tooling or transitive dependencies, and preserve notices in redistribution. Artwork, logos, recorded voices and model binaries are not covered by the new MIT grant. The existing deploy workflow and its historical assets are preserved; no new redistribution right is claimed for those items.

The generated `dist/app.js` includes the adapted dictionary and bundled dependencies; it is a mixed-license file, not MIT-only. The upstream Vosk-browser notice is additionally preserved at the repository root; retain it when distributing the full build.

The upstream precompiled sherpa-onnx WASM includes TTS/native phonemization components with additional license obligations. The readable source publication does not duplicate that precompiled binary. Before redistributing a restored binary build, verify the upstream component licenses and any corresponding-source requirements for the exact runtime. The original deployed archives have not been changed by this source release.
