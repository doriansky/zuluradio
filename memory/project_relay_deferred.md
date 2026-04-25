---
name: Gun.js relay deferred
description: Task 13 (Gun.js relay setup) is the only remaining plan item — deferred until before first real show
type: project
---

Gun.js relay setup (Task 13) is the only unfinished item from the 2026-03-30 redesign plan.

**Why:** Currently `Gun()` is initialized with no relay (localStorage only), so live state only works within the same browser on the same machine. Cross-device broadcasting requires a relay.

**How to apply:** When the user returns to this, the one-line change is at `vinyl-stream.html:654` — replace `Gun()` with `Gun({ peers: ['https://your-relay-url/gun'] })`. Three options: self-hosted VPS (Option A), Railway/Render/Fly.io free tier (Option B, recommended), or existing public relay (Option C, fragile).
