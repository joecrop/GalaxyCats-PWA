# Galaxy Cats

A free, offline puzzle game. Slide colored galaxies over matching cats to absorb them. 2,701 levels, no timer, no ads,
no accounts. Runs in the browser as an installable PWA on GitHub Pages.

    npm install
    npm run dev       # dev server
    npm test          # engine, parity, level-data and save tests
    npm run e2e       # Playwright smoke test (needs Chrome installed)
    npm run build     # production build into dist/

Play it, then use your browser's "Add to Home Screen" (iOS Safari: Share > Add to Home Screen) to install it.
`#level=N` in the URL opens level N.

## Docs

- [Architecture](docs/ARCHITECTURE.md): how the code is laid out and how the engine was verified against the iOS original
- [Level format](docs/level-format.md) and [stars and progression](docs/stars-and-progression.md)
- [Mechanics reference](docs/dropthecat-mechanics-analysis.md), [board and pieces](docs/01-board-and-pieces.md), [slide input](docs/02-slide-input.md), [gravity and resolution](docs/03-gravity-resolution.md), [glossary](docs/glossary.md)

## Regenerating level data and icons

    npm run convert-levels -- /path/to/old-ios-repo/Resources/Levels
    python3 tools/make-icons.py      # needs Pillow

## Deploying

Push to `main`. In the GitHub repo settings, set Pages > Source to "GitHub Actions" once. The workflow tests, builds with the
right base path, and publishes.
