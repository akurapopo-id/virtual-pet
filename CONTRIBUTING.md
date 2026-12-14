# Contributing to Virtual Pet

Thanks for wanting to help! 🐾

## Getting started

1. Fork the repo and create a branch from `main`.
2. Build and run with `tools/build-app.sh --open`.
3. Make your change and check it in the running app.
4. Open a pull request describing what changed and, for visual changes, include a screenshot or GIF.

## Guidelines

- **Keep it light.** The app should stay small, dependency-free and easy on the battery.
- **Privacy first.** Don't add network access, screen capture, or anything that needs extra macOS permissions.
- **Art is code.** Sprites are drawn by the JavaScript engine in `art/`. Change the art there, then run `node tools/export-sprites.js` (or `tools/build-app.sh`) to regenerate `app/Resources/Sprites`. Commit both.
- **Run the self-test.** `tools/build-app.sh` runs `VirtualPet --selftest`; make sure it passes.
- **Pet text is English.** Anything a pet says or shows in a speech bubble, and all menu text, should be in English.

## Ideas

- New pets or new random tricks
- Translating Indonesian code comments and file names to English
- Work-buddy features: Pomodoro, break and water reminders

## Reporting bugs

Open an issue with your macOS version, what you did, what you expected, and what happened. A screen recording helps a lot.
