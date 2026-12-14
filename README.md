# Nordic Split — Biathlon Timer

A mobile-first, offline-capable biathlon timer built with React, TypeScript, and Vite. Races and timing data are stored on the device in `localStorage`.

## Features

- Interval and mass-start race formats with an audible start signal.
- Participant cards with individual start, finish, split, shooting, and target-wait controls.
- Official elapsed time subtracts recorded target-wait periods; raw elapsed, wait, shooting, and split times remain available.
- Configurable shooting-bout count per race.
- Configurable interval between interval starts, with negative countdowns and automatic start beeps.
- Five individual hit/miss targets for each shooting bout.
- Race event timeline, per-participant event history and undo-last-event controls.
- Final results include ski-leg and shooting times, wait duration, and hit totals.
- Explicitly end a race and review a sorted final results list.
- Requests a screen wake lock during an active race when the browser supports it.
- Swedish and English interface.
- Import or export a race and its results as JSON.
- PWA service worker for offline use after the first visit/install.
- Manual app refresh control to check for and activate the latest service-worker build.
- Shows the app version and build number; each GitHub Actions build increments the build number.

## Run locally

Requires Node.js 20 or newer.

1. Install dependencies with `npm install`.
2. Start the development server with `npm run dev -- --host 0.0.0.0`.
3. Open the local address shown by Vite.
4. Check the production bundle with `npm run build`.

## Install on iPhone

Deploy the production build to an HTTPS host, open the site in Safari on the iPhone, then choose **Share → Add to Home Screen**. Launch the installed app once while online so its service worker can cache the app shell; race records are kept on that iPhone and are not synced to other devices. The app requests a screen wake lock while a race is active where supported, but iOS may still suspend timers if the app is backgrounded, so keep it foregrounded during a race.

## Publish on GitHub Pages

The repository includes a GitHub Actions workflow that builds `main` and publishes the generated site to the `gh-pages` branch. In the repository's **Settings → Pages**, select **Deploy from a branch**, choose `gh-pages` and the `/ (root)` folder, then save. The site is served at `https://joli530.github.io/biathlontimer/`. Future pushes to `main` rebuild and update `gh-pages`; the first deployment may take a few minutes.

## Timing notes

A start beep is played on race start and on each interval participant's start. Shooting bouts can be started and ended on the participant card. Use **Target wait** while a participant is held for an occupied target; end that wait when the target is free. The full wait duration is deducted from the official time. Splits are recorded in official time, excluding completed waits.
