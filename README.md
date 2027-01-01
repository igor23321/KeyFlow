# KeyFlow

[Try KeyFlow](https://igor23321.github.io/KeyFlow/) | [Русская версия](#о-проекте) | [Report an issue](https://github.com/igor23321/KeyFlow/issues)

KeyFlow is a browser-based learning tool for Mandarin Chinese. It helps learners turn spoken phrases into text, look up unfamiliar words and retain vocabulary through spaced review. These steps happen in the same web app rather than across a separate transcription tool, dictionary and flashcard app.

## Features

- Speech recognition from the microphone and audio files; a lightweight Vosk recognizer and an optional more accurate Zipformer model.
- Mandarin text, pinyin, a Chinese–Russian dictionary and editable flashcards with spaced repetition.
- Prerecorded male and female pronunciation for built-in vocabulary and example lessons, and a local voice fallback where supported.
- Daily vocabulary, session history, CSV/TSV export for Anki, and learning-data backup.
- Local storage of learning data, without accounts or an application server. Audio recognition runs in the browser. The browser may need to download model assets first.

Microphone access requires HTTPS or localhost and permission. The optional model needs additional memory and storage; recognition accuracy and speed vary by browser, recording and device.

## Development

The existing deployment uses a split base archive and versioned overlays. The [Pages workflow](.github/workflows/pages.yml) records the exact archive sequence and SHA-256 checksums for reproducing the deployed release. The readable source and tests published alongside those archives are from the same **December 30, 2026** release; the deployed site is unchanged.

The editable source is in [`source/`](source/), including the app, UI stylesheet, tests and build scripts. Generated bundles and large assets remain in the existing deployment archives. For local development, use Node.js 24 and Python 3 (FFmpeg is needed for the separate recognition integration test):

```sh
git clone https://github.com/igor23321/KeyFlow.git
cd KeyFlow/source
python3 tools/restore_release_assets.py --archive-dir ..
python3 tools/fetch_zipformer_assets.py
npm ci
npm run build
npm test
npm run dev
```

See the [source restoration guide](source/SOURCE-RESTORE.md) and [recognition notes](source/ASR-README.md) for the exact release and its model requirements.

Open <http://127.0.0.1:4173/>. First-time setup requires network access. The workflow manually publishes only the restored `dist/` folder; ordinary source or documentation commits do not redeploy the site.

## Contributing

Issues and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md) for what to include in a useful report. Please do not share private recordings or user backups when reporting bugs.

## Licensing

The [MIT License](LICENSE) applies to original KeyFlow software and documentation authored by the project maintainer, not to the entire contents of historical archives, generated bundles, models or third-party assets. The adapted `source/src/lexicon.json` is licensed under CC BY-SA 4.0. Its provenance and modification notice are in [LEXICON_CREDITS.txt](LEXICON_CREDITS.txt).

Third-party components retain their applicable upstream terms. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) and the [original license bundle](THIRD_PARTY_LICENSES.txt). Artwork, trademarks, voice recordings and model weights are not newly licensed under MIT by this repository update.

## О проекте

KeyFlow помогает учить китайский на слух. Приложение распознаёт произнесённую фразу, позволяет разобрать незнакомые слова по словарю и сохранить их в карточки. Есть интервальные повторения, озвучка мужским и женским голосами, слова дня и резервное копирование учебных данных. Распознавание работает локально в браузере.

[Открыть приложение](https://igor23321.github.io/KeyFlow/).

Для локальной сборки выполните команды из раздела Development. Читаемые исходники находятся в папке [`source/`](source/). Скрипт восстановления проверяет контрольные суммы старых архивов перед извлечением ресурсов. У оригинального кода лицензия MIT, у сторонних компонентов и словаря остаются их собственные лицензии.
