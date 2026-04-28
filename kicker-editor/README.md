# Kicker Cut

A browser-based video editor that turns raw kicker footage into an X-ready
recruiting reel. Smart-assist editing: drop a video, mark or auto-detect the
kick moments, type distance + hangtime, render a 1920×1080 H.264 MP4 sized
for X's free-tier 140-second limit.

Built for one specific use case: high-school placekicker / punter recruiting
tape that follows what college special-teams coaches actually want.

## What the app does

1. **Athlete bio** — name, jersey #, school, class year, position, height,
   weight, GPA, hudl link, contact email. Saved to `localStorage` on this
   browser only — never uploaded.
2. **Footage upload** — drag and drop one or more `.mp4` / `.mov` files. They
   stay in the browser; nothing leaves your machine.
3. **Kick markers** — auto-detect kick impacts via Web Audio peak detection,
   or scrub the player and tap **Mark kick**. Per kick: distance (yards),
   hangtime (auto-prefilled from the next audio peak when found), kick type
   (FG / KO / Punt / Practice). Drag rows to reorder; **Sort best-first**
   ranks by distance × type-weight + hangtime.
4. **First-clip kicker arrow** (optional) — click on the first frame to drop
   a single jersey-number callout. Coaches dislike heavy telestration, so
   this is intentionally one-time, not per-clip.
5. **Render** — produces `<lastname>-x-cut.mp4`:
   * 1920×1080, H.264 high profile, 30 fps, AAC stereo 128 kbps
   * `+faststart` for fast preview on X
   * 3-second bio intro card, then 6-second window per kick
     (1.5 s pre-contact + 4.5 s post)
   * Bottom-right per-clip overlay: distance · hangtime · type
   * ≤140 s total, well under the 512 MB / 140 s X free-tier ceiling

## Run locally

This is a static site. Any HTTP server works.

```bash
cd /path/to/pingpong
python3 -m http.server 8000
# open http://localhost:8000/kicker-editor/
```

> **Why not just `file://`?** ffmpeg.wasm fetches its core/wasm files from a
> CDN — `file://` blocks cross-origin requests. Use a real server.

**Recommended browser**: desktop Chrome. Safari and mobile work for marking
clips but render is slow and may run out of memory on long source files.

## Deploy

Drop `kicker-editor/` onto any static host (GitHub Pages, Netlify, Vercel,
Cloudflare Pages). No build step, no environment variables, no backend.

Note: the app itself only needs basic static hosting. If you later want
multi-threaded ffmpeg (~2× faster), the host must send these headers:

```
Cross-Origin-Opener-Policy: same-origin
Cross-Origin-Embedder-Policy: require-corp
```

The current single-threaded core is intentional — works on plain static hosts.

## What the recruiting reel follows

The template was built from college special-teams coach guidance:

* Landscape 16:9 HD — vertical reels are dismissed for evaluation.
* Best kicks first — coaches stop watching after 20–30 seconds.
* Ball flight visible end-to-end with field in the bottom third — frame from
  high in the stands.
* Identify the kicker once on the first clip, not every clip.
* Distance + hangtime corner overlay.
* No music, no freeze-frames, no heavy graphics — they hide form.
* Show variety of distances and conditions; coaches check flag/jersey for
  wind-aided cherry-picks.

## File map

```
index.html           UI shell + four-step wizard
styles.css           Dark theme, recruiting-grade layout
storage.js           localStorage bio (load/save/clear)
audio-detect.js      Web Audio RMS peak finder for kick impacts
template.js          Canvas intro card + ffmpeg drawtext arg builder
ffmpeg-pipeline.js   ffmpeg.wasm orchestration (trim, encode, concat)
app.js               UI controller, state, event wiring
```

External (loaded via CDN):

* `@ffmpeg/ffmpeg@0.12.10` — wasm runtime
* `@ffmpeg/util@0.12.1` — blob/URL helpers
* `@ffmpeg/core@0.12.6` — wasm core (single-threaded build)

## Limits & caveats

* **Memory**: source files are loaded into the wasm filesystem one at a time
  and freed before the next, but a single source file should stay under
  ~400 MB to leave room for encoding on Chrome (~1 GB cap).
* **Speed**: ffmpeg.wasm is ~24× slower than native. With `-preset ultrafast`
  a 140-second output renders in roughly 2–4 minutes on a recent laptop.
* **Auto-detect false positives**: cheering and whistles can trigger peaks.
  The 1.5 s refractory window helps; you can still delete bad markers.
* **Hangtime auto-fill**: based on detecting the ball-landing transient
  1.2–6 s after impact. Won't always work (loud crowd, soft landings) —
  type it in if it's blank.
* **Distance**: typed by you. Computer-vision distance estimation from one
  camera angle isn't reliable enough to ship.

## Roadmap (not built)

* Full ~3 min recruiting reel (separate output cut)
* Slow-mo replays for one or two showcase kicks
* Hudl direct import
* Direct post to X via the X API (would need OAuth + API approval)
