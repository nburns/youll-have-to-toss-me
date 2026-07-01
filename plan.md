# toss-me

A mobile website that detects phone tosses via accelerometer and scores them by height.

## Overview

Works as a plain website — no App Store, no review process. Uses `DeviceMotionEvent` for broadest
compatibility (iOS Safari + Android Chrome). Desktop and unsupported devices get a "not supported"
screen.

Deployed as a PWA via GitHub Pages, with a Cloudflare Worker backend for the leaderboard.

---

## Tech stack

- **Frontend**: Vite + vanilla TypeScript (`npm create vite@latest -- --template vanilla-ts`)
- **PWA**: `vite-plugin-pwa` — generates service worker and manifest, enables home screen
  installation and full-screen launch
- **Hosting**: GitHub Pages, deployed via GitHub Actions on push to main. Set `base` in
  `vite.config.ts` to the repo name for correct asset paths.
- **Backend**: Cloudflare Workers + D1 (SQLite)
  - Free tier: 100k requests/day, 5GB storage, 25M row reads/day, 50k row writes/day — no pausing
  - Paid tier if needed: $5/month flat for 10M requests/month, then $0.30/million
- **Infra**: OpenTofu with the Cloudflare provider
  - Manages: D1 database, Worker deployment, Worker ↔ D1 binding, HMAC secret env var
  - Build step (compile Worker TS → JS bundle) runs before `tofu apply`, via Makefile
  - OpenTofu state stored remotely (e.g. Cloudflare R2 or any S3-compatible backend)

---

## Phase 1 — Client-side, height mode

### Height calculation

Don't integrate acceleration (drift makes it useless). Derive height from airtime via kinematics:

```
peak height = ½ × g × (airtime / 2)²
```

During freefall the phone is in ~0g, so airtime is clean and accurate. A 1-second toss ≈ 1.2m
peak height.

### Detection pipeline

1. Freefall start — total acceleration drops below threshold (e.g. < 0.2g) for a minimum duration
   to filter brief bumps
2. Freefall end / catch — acceleration spikes above threshold (e.g. > 2g) after the freefall window
3. Drop detection — freefall ends without a catch spike (phone hits ground); record as a drop with
   distinct feedback
4. Calculate airtime → peak height → display

### Calibration

Run once on first launch, result stored in `localStorage`.

1. Show screen: "Set your phone on a flat surface, then tap Start"
2. Sample `DeviceMotionEvent` for 2-3 seconds
3. Compute mean and stddev of total acceleration across the window
4. Set freefall threshold = mean - N×stddev (N ≈ 3-4)
5. Catch threshold = resting mean + 1.5g (fixed multiplier, no second calibration step needed)

Flat-surface instruction is critical — holding the phone introduces breathing/hand noise that gets
baked into the threshold.

Recalibration available from settings for users who switch devices or get bad results.

### iOS permission flow

`DeviceMotionEvent.requestPermission()` must be called from a user gesture (tap). Gate everything
behind a "Start" button — don't try to request permission on page load.

### Height mode game loop

- Single toss: show peak height after each catch
- Session: track best toss height and attempt count
- Drop: distinct visual/haptic feedback, counted separately
- Height display in meters, with feet toggle

### UI

- Minimal: large height readout, session best, attempt/drop count
- Clear in-air vs. caught state so user knows the app is tracking
- "Not supported" screen for desktop or devices without accelerometers

---

## Phase 2 — Leaderboard

### Security model

No persistent accounts — the signing key never touches the client:

1. Client requests a short-lived HMAC token from the Worker at session start
2. Worker generates and returns the token (secret lives in Worker env var only, never in the JS bundle)
3. Client submits score + token to the Worker
4. Worker verifies token, runs plausibility checks, writes to D1

Remaining attack surface: someone with a valid token submitting a fake score. Plausibility checks
are the backstop. Good enough for a fun leaderboard — not a competition with prizes.

### Plausibility checks (Worker-side)

- Reject airtime > 10s (implies > ~120m — physically impossible)
- Rate limit submissions per IP

### Score submission

- Player enters a display name before submitting
- Submit: name, best height, attempt count, drop count, session date

### Leaderboard views

- All-time best single toss height
- Daily / weekly filter
- Most catches in a session (future mode)

### Identity

Anonymous: name entered at submission only, no accounts. Can revisit if abuse becomes an issue.

---

## Future game modes

Height first, others to be designed later. Possible directions:
- Catch count (most catches in a session)
- Longest airtime
- Combo / streak multiplier for consecutive catches
