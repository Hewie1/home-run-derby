# Diamond Legends

**Diamond Legends** is a polished browser and desktop baseball experience featuring:

- **Diamond Duel:** Head-to-head live at-bats with a precision plate coverage indicator.
- **Batter Quest:** Progress through eight pitchers and unlock the championship.
- **Home Run Derby:** Swing for 60 seconds, then face a randomly selected MLB legend.

## Play

- Live web: https://hewie1.github.io/Diamond-Legends/
- Local web: `npm start`
- Desktop: `npm run desktop`

## Controls

| Action | Control |
| --- | --- |
| Move plate coverage indicator | Mouse or WASD/arrow keys |
| Swing | Space or the Swing button |
| Fine aim | Shift + movement key |

## Development

```sh
npm install
npm run check
npm start
npm run desktop
```

## Desktop builds

Build native packages for Windows, macOS, or Linux:

```sh
npm install
npm run desktop
npm run dist:win
npm run dist:mac
npm run dist:linux
```

The desktop packages are written to `dist/`.

## Project structure

- `index.html` — application shell and start screens
- `styles.css` — responsive visual system
- `script.js` — game simulation, audio, and UI behavior
- `assets/` — baseball audio
- `desktop/` — Electron desktop shell and local web server

