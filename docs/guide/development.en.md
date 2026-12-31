# Development and builds

[Home](../../README.md) · [简体中文](development.md)

[Architecture](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/docs/architecture/README.md) · [Contributing](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/CONTRIBUTING.md) · [Official plugins](https://github.com/InhamiRei/Codex-DragonGirl/tree/main/plugins)

Use Node.js 24 or newer. Windows native components use the system .NET Framework compiler. macOS native components require the Xcode Command Line Tools.

```sh
npm ci
# Windows and macOS only
npm run build:native
npm start

# Local checks list native desktop cases as skipped
node scripts/tools/fetch-reference-audio.mjs --offline
npm run check
npm run test:quiet
# Optional. Install the headless runtime once with npx playwright install --only-shell chromium
npm run test:match3:headless

# Run desktop checks on GitHub-hosted runners or a dedicated test machine
npm run test:isolated
npm run test:match3
# Composer test on macOS and Windows. The test app needs Screen Recording permission on macOS.
npm run test:composer
npm run verify:project
```

Local `npm test` defaults to quiet mode. To test a pushed branch on all three platforms, run **三端桌面专项验收** in GitHub Actions. On dedicated test machines, configure `DRAGONGIRL_TEST_DESKTOP=isolated` only in the isolated test session. Desktop tests use their own app and data folders. The sound tests use a cached copy of the original audio. Builds are written to `output/`, and test reports are under `.artifacts/`.

```sh
# Windows x64, on Windows or GitHub Actions
npm run test:windows
npm run package:win
npm run verify:windows

# Linux x86-64, X11 desktop with xdotool and xprop
npm run test:linux
npm run package:linux
npm run verify:linux

# Apple Silicon macOS
npm run test:desktop
npm run test:app
npm run test:startup
npm run test:position
npm run test:follow
npm run test:bubble
npm run test:eyes
npm run test:blink
npm run test:expression
npm run test:menu
npm run test:performance
npm run test:sad
npm run test:characters
npm run test:kanna
npm run test:dragon-config
npm run test:art-styles  # Compare every outfit and style with the desktop, including actions and restart checks
npm run test:accounts
npm run package:mac
npm run verify:package
```

Kanna's expression and gaze overview is in `.artifacts/kanna/expressions.png`. The transparent originals and linework report are in the adjacent `linework/` folder. The full project audit covers syntax, unit tests, and desktop behavior. Find the report and logs in `.artifacts/project-audit/`.

For a release, synchronize the app and lockfile with `npm version <version> --no-git-tag-version`. Run the three-platform release workflow in GitHub Actions or push a `codex/release-v*` packaging branch. It builds Windows x64, Linux x64, and Apple Silicon macOS from the same commit.

Attach only the six installable packages, including portable builds, from the **Release** workflow artifact to the draft GitHub Release. The workflow verifies each package’s version, size, and SHA-256 digest. After upload, confirm that GitHub’s SHA-256 digest matches the local digest for each file before publishing with the `v<version>` tag. Keep checksum files such as `SHA256SUMS.txt`, build manifests, build reports, and verification reports locally or in the platform workflow artifacts.

## Headless checks

Use `npm run test:plugin-list:headless` for the plugin filters, update states and six languages. The test uses a muted Chromium Headless Shell. See [contribution guidelines](https://github.com/InhamiRei/Codex-DragonGirl/blob/main/CONTRIBUTING.md).
