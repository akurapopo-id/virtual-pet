# Virtual Pet 🐾

A tiny pixel-art pet that lives on your Mac desktop. It walks along the bottom of your screen, hops onto window title bars, climbs the screen edges, hangs from the menu bar, and keeps you company while you work.

![Virtual Pet sprites: corgi, cat, capybara, dinosaur and panda eating and being petted](docs/pets.png)

Native macOS app written in Swift + AppKit. No Xcode project, no dependencies, no network access, no sound.

## Features

- **Six pets:** corgi, cat, capybara, dinosaur, panda and raccoon, all hand-built detailed pixel art. Have several on screen at once (one of each kind).
- **Lives on your desktop:** walks above the Dock, stands on top of other windows (and rides along when you move them), jumps up to and down from windows, climbs the screen edges and hangs under the menu bar.
- **Physics:** pick a pet up, drag it around, and throw it. It falls with gravity and lands.
- **Interaction:** click to say hi, move the cursor over it to pet it, feed it, play ball, or play chase with your cursor.
- **Random tricks:** every now and then a pet does something silly (backflips, guitar, a hot-spring soak…). Frequency is adjustable, or turn it off.
- **Stays out of the way:** transparent windows that only catch clicks on the pet itself, menu bar icon only (no Dock icon), Do Not Disturb, auto-hide during full screen, open at login, multi-monitor support.

## Requirements

- macOS 14 (Sonoma) or later
- Swift 6 toolchain (Xcode or the Command Line Tools: `xcode-select --install`)
- Node.js (only to export the sprites from the art engine)

## Build and run

```bash
git clone https://github.com/akurapopo-id/VirtualPet.git
cd VirtualPet
tools/build-app.sh --open
```

This exports the sprites, builds a release binary, assembles `build/Virtual Pet.app` (ad-hoc signed), runs a sprite self-test and launches it. Look for the pet icon in the menu bar. Copy the app to `/Applications` if you want to keep it.

Without `--open` it only builds.

## Usage

Everything lives in the menu bar icon:

| Menu | What it does |
|---|---|
| Add a Pet / Send a Pet Home | Put pets on screen or remove them |
| *(per pet)* Feed, Play Ball, Play Chase, Do a Trick | Interact with one pet |
| *(per pet)* Change Into | Swap to another animal |
| Feed Everyone / Call Everyone Back / Send Everyone Home | Act on all pets |
| Size | Pet size |
| Random Tricks | How often pets do silly things |
| Do Not Disturb, Hide During Full Screen | Keep pets quiet while you focus |
| Open at Login | Start automatically |

On the desktop: **click** a pet to greet it, **wiggle the cursor** over it to pet it, **drag** to carry it and **release while moving** to throw it. Drop it near a screen edge and it grabs on and climbs.

## Project layout

```
app/                 Swift package (AppKit app)
  Sources/VirtualPet/  App delegate, pet behaviour state machine, windows, sprites
  Resources/Sprites/   Exported sprite strips + manifest.json (generated)
  Info.plist
art/                 Pixel-art engine in plain JavaScript: every pet and animation is drawn in code
tools/
  build-app.sh         Export sprites, build and bundle the .app
  export-sprites.js    Renders art/*.js into PNG strips for the app
  *-sheet.js, *.py     Helpers for contact sheets and previews
preview/             Browser previews of the art and animations
docs/                Images for this README
```

### Previewing the art

The art can be previewed in a browser without building the app:

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

Then open <http://127.0.0.1:4173/preview/hewan.html>.

### Debug environment variables

| Variable | Effect |
|---|---|
| `VP_DEBUG=1` | Verbose behaviour logging |
| `VP_DOCK=1` | Also show the menu in the app menu bar (for automated testing) |
| `VP_FORCE=jump\|climb\|hang\|feed\|ball` | Make pets prefer a given behaviour |
| `VirtualPet --selftest` | Check every sprite loads, then exit |

## Privacy

Virtual Pet reads only the **positions** of other windows (via `CGWindowListCopyWindowInfo`) so pets can stand on them. It never reads window contents, never captures the screen, and needs no Accessibility, Input Monitoring or Screen Recording permission. It makes no network connections.

## Contributing

Issues and pull requests are welcome, whether it's a bug fix, a new animation or a new pet. See [CONTRIBUTING.md](CONTRIBUTING.md).

Note: some code comments and file names are in Indonesian (for example `kucing` = cat, `rakun` = raccoon, `hewan` = animal). Translations in PRs are welcome too.

## License

[MIT](LICENSE)
