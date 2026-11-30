# GYM 60

Gym60 is a local-first workout tracker for progressive overload. It runs as a static app on GitHub Pages and stores workout history and settings in the browser under `gym60:v1`. Export a JSON backup from **Data** before clearing site data or changing devices. V1 backups can be imported directly. Existing users can opt into the revised programme from **Train** while keeping custom templates.

## Develop and verify

GitHub Actions uses Node 22.

```sh
npm ci
npm run dev
npm run check
npm test
npm run build
```

The app is served under `/gym-60/`. The service worker runs only in a production build. Run the browser smoke test from the repository root after building:

```sh
python -m pip install playwright==1.62.0
python -m playwright install chromium
python tests/browser_smoke.py
```

The browser test uses a synthetic legacy backup and a temporary HTTP server. Set `GYM60_CHROMIUM` to use an installed Chromium binary. The smoke test uses iPhone viewport and touch emulation. Physical iOS Safari background behavior needs device testing.

## Session timing and offline use

The default plans estimate 46–48 minutes of lifting, between-set rest and exercise changes using 45 seconds per set and 90 seconds per exercise change/setup. Set aside additional time for warm-up, equipment queues and optional core work. The 60-minute display is a planning reference. Take longer rests when needed.

Active time accumulates while the app is visible and the session is running. Rest deadlines use wall-clock time and survive a reload. A workout with 30 minutes of inactivity offers resume, save or discard on return. The app has no background notification service. Sound and vibration are best effort under browser policies.

The first online visit caches the production app. A downloaded update takes control after the previous app windows are closed. Closing and reopening the home-screen app after an update allows the new cached version to start. Worker cache updates do not touch workout storage.

Merging the verified pull request into `main` triggers the existing GitHub Pages deployment workflow.
