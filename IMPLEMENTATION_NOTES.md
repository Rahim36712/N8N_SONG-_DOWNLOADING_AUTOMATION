# AuraDisc Pro: reliability and retro UI pass

## Colorful listening experience — 2026-11-18

- Replaced the old palette direction with the user's coordinated white, red,
  blue, light-green, and yellow request. Added selective frosted surfaces and
  higher-contrast actions. Four persisted accent variants replace the old menu.
- Added a hero with actual collection artwork, up to four real quick picks,
  library search and format chips, and a fixed playback dock with native seek and
  volume inputs, previous/next, shuffle, lyrics, and a bounded Up Next popover.
  Hero/picks/library precede the optional studio. All controls use the existing
  audio/App state; filtering preserves indices and survives library rerenders.
- Motion covers staggered entrances, track changes, pointer tilt, hover/press
  feedback, and a playback-linked record label. Reduced motion disables it;
  label motion pauses offscreen/hidden. The dock is hidden/inert for dialogs.
- New files: static/chroma.css and static/experience.css/js. Three.js materials
  now use white/blue/red/mint/yellow accents. No production dependencies added;
  no backend, download logic, actual songs, commits, or pushes changed in this pass.
- Fixed focus-held seek thumb updates, same-file metadata refresh, first-track
  dock metadata, and narrow-phone artwork overflow during review.
- Validation: 77 pytest checks; all studio/fallback/export browser checks; the
  54-track suite at five DPRs; and tests/browser_experience.cjs covering hero,
  quick picks, dock transport/seeking/volume/queue, filtered playback, formats,
  same-file metadata updates, empty library, native/fullscreen dialogs, accent
  persistence, 320/390px layouts, reduced motion, no page errors/external requests.

## Listening studio redesign — 2026-11-18

- The new studio opens in Vinyl on its first visit, then remembers the selected
  view under auradisc-studio-view. Receiver is retained with an Explore studio
  entry point. White/cream/olive colours and existing playback controls remain.
- Rebuilt the scene with rounded bevelled plinths, procedural oak grain, machined
  strobe details, grooved vinyl, soft cached shadows, a measured spectrum halo,
  and restrained dust. The room adds acoustic slats, rug, lamp, and furnishings.
- Studio/Detail/Overhead camera presets and Save visual PNG export work from
  both 3D scenes and 2D visualizers. Added elapsed/remaining readouts, artwork,
  and a measured spectrum level strip. Frequency landscape and Resonance rings
  join the three existing visual styles with redesigned graphic compositions.
- No production dependencies were added. One lazy audio context, visibility
  gating, reduced-motion support, low-power detail, DPR caps, and disposal remain.
- Verified 77 pytest checks, PNG signature/dimensions/content, camera buttons,
  all five styles, playback, fullscreen, mobile, fallback/recovery cases, and the
  54-track high-DPI suite at five display scales. Provider calls remain synthetic;
  real music files and existing uncommitted backend work were not changed.

## Optional 3D listening collection — 2026-11-17

Follow-up: corrected the Coverflow canvas CSS size on high-DPI displays. Its
drawing buffer already scales with DPR; without explicit CSS width/height the
canvas also occupied that larger size in the page, misaligning covers and labels.
`tests/browser_coverflow.cjs` uses a synthetic 54-track library at DPR 1, 1.25,
1.5, 2, and 3, checks receiver/fullscreen canvas bounds, navigation, view switching,
and resizing, and deliberately reinstates the old sizing to prove the regression
is detected. Earlier three-track browser verification at DPR 1 missed this case.

- Added Receiver / Vinyl / Listening room / Visualizer views. Uses the already
  vendored Three.js r128; the separate Three.js source download is not installed
  over the app's existing runtime. Backend/API/download behavior is unchanged.
- Procedural turntable, artwork label, progress-driven articulated tonearm, eased
  spin, frequency display, room console, and bass-reactive speaker cones. Album
  browsing progressively enhances the existing accessible carousel with lit 3D
  jackets and reflections; missing WebGL retains its CSS implementation.
- Vintage spectrum, waveform ribbon, particle orbit, fullscreen listening mode,
  and optional artwork-coloured karaoke atmosphere. One lazily created Web Audio
  source feeds playback directly and analysis separately; failed context resumes
  can be retried by another user gesture. Audio remains ordinary element playback
  until a context can run. These are frequency-driven effects, not beat detection.
- Optional code lives in static/listening.js, listening-scene.js, listening.css,
  and coverflow-3d.js. Existing template controls and App state remain authoritative.
  Fullscreen hooks include native browser exits. View/style/low-power preferences
  persist locally. Rendering pauses offscreen/hidden, respects reduced motion,
  caps DPR at 1.5, bounds visible album textures, and disposes scenes on switches.
- Preserved all pre-existing uncommitted work, including music-folder settings,
  launchers, and backend changes. No commits, pushes, or real-library changes.

Validation: 77 pytest checks pass, including syntax checks for the new local
scripts and asset existence. Python compilation and git diff --check pass.
The isolated browser suite covers measured nonzero FFT data, artwork and escaped
metadata, playback across view switches, carousel navigation, volume, fullscreen
tab/native-exit transitions, karaoke, mobile sizing, persisted preferences,
reduced motion, repeated mode switches, unsupported WebGL/Web Audio, missing
artwork, and recovery after an initial rejected audio-context resume. The suite
records page errors and external requests; both remain empty. Synthetic tracks
and artwork are used; real downloads/providers and the user's songs are untouched.

Reproduce browser checks with an installed Playwright and Chromium/Chrome:

```powershell
.venv\Scripts\python.exe tests/preview_server.py --signal --artwork
# In a second terminal:
node tests/browser_listening.cjs
```

Set PLAYWRIGHT_MODULE to an existing Playwright module directory and CHROME_PATH
to a Chrome executable if needed. No browser test dependency was added to the app.
Pass --clean to the preview server for plain screenshot titles; omit --artwork to
exercise artwork fallbacks. Enter quit in the preview terminal to remove fixtures.

---

Updated 2026-10-06. Existing uncommitted Coverflow/artwork work was preserved.
The historical standalone mockup and the real music library are not app fixtures.

## Implemented

- Cream/olive receiver styling, Comfortaa text, tactile transport, static paper
  texture, and a responsive two-line mobile vault. Retains Coverflow and
  fullscreen-only lyrics. Removes the continuous WebGL mesh background.
- Escape metadata, playlist labels, artwork attributes, and lyric text before
  HTML rendering; encode apostrophes in filenames used by inline handlers.
  Search/download payloads keep original text, not HTML entities.
- Labels, keyboard-operable sliders and carousel cards, dialog focus trapping,
  Escape dismissal, focus recovery after queue updates, and reduced motion.
- Same-host/same-origin browser checks, cross-site request rejection, JSON type
  validation, a 1 MB request limit, audio-only streaming, and safe playlist paths.
  CLI/n8n calls without Origin and synchronous download response shapes remain
  compatible. This is still a trusted local-machine app, not an authenticated
  public service; do not expose its port to a network.
- Matching fails when all sources fail the title gate. There is no unvalidated
  first-search-result fallback. Fatal private/unavailable errors fail fast.
- One shared download concurrency budget (configured 1–8 workers), bounded
  playlist size, cancellation through nested playlists and subprocess search /
  legacy spotdl, atomic playlist queue capacity checks, and idempotent archive
  writes. Queued cancellation prevents the worker from starting.
- Playlist failures/partial results are failures, not false success. Queue
  errors have details/retry. Cancel/delete/open-playlist requests check HTTP
  results instead of silently pretending success.
- Monotonic SSE event IDs survive ring-buffer trimming. SSE reconnects with
  polling fallback; the page restores jobs from the running server. Progress
  still patches only affected bar/percent nodes, coalesced at 400 ms.
- Playback identity follows filenames across library reorder/refresh. Missing
  current files stop playback; rejected playback surfaces an error.
- Honest MP3/FLAC/resampled-FLAC descriptions and MP3 defaults. Unknown bitrate
  remains unknown. Encoding/resampling cannot recover source quality.
- ALAC is included in library scans; requirements.txt is no longer ignored;
  text line-ending policy is explicit in .gitattributes.

## Verification

```powershell
python -m pytest tests/ -q
python -m py_compile app.py download_song.py tests/preview_server.py
git diff --check
python tests/preview_server.py
```

58 tests pass, including inline JavaScript syntax (when Node is available),
asset locality, escaping helpers, and mocked API/engine regressions. Node was
available for this run. No new dependencies were installed.

The preview serves silent synthetic WAV tracks on http://127.0.0.1:5057 and
replaces provider, artwork, play-count, and library access. Enter `quit` to shut
it down and remove its temporary files. `--clean` omits the HTML-marker title
for screenshots. Only the explicit `?figma=1` preview response injects Figma's
capture script; the production template has local assets only.

Browser checks covered desktop and an actual 390 x 844 emulated viewport:
artwork fallback, apostrophe filenames, plain-text lyrics/metadata, playback,
keyboard volume, fullscreen lyrics, dialog Escape/focus, completion/failure/
retry/cancellation, reload recovery, playlist selection, and playing-track
identity after a new download reorders the vault. Mobile vault, playlist rows,
and queue cards fit without horizontal overflow. Provider calls and downloads
were synthetic; no real songs were downloaded or deleted in this pass.

Two abandoned fixture folders from forced server restarts remain under
`C:\Users\RJ\AppData\Local\Temp`: `auradisc-preview-2boqlc8f` and
`auradisc-preview-2fsddpcx`. Their contents were verified as synthetic silent
WAV files only; cleanup was rejected by execution policy. Later previews use
graceful shutdown and clean up their own temporary folder.

## Figma reference and remaining limits

[Retro reference capture](https://www.figma.com/design/D5IdcpVJXsR1AUwuW5BPTM?node-id=2-2)
contains editable captured text and frames (204 frames, 101 text nodes inspected;
only discrete record artwork is raster). Figma's Starter-plan tool limit stopped
the component/token reconstruction and visual QA. This is a reference capture,
not a finished component library, and predates the final minor app refinements.

- Jobs are in memory: page reload recovery works while the server is alive.
  A server restart loses jobs; active clients mark expired/missing jobs failed.
- Cancellation is cooperative during in-process extraction, metadata requests,
  tagging, and ffmpeg processing. An already-running operation may finish before
  the next cancellation check; there is no rollback of downloaded files.
- Real YouTube/Spotify downloads, credentials/cookies fallback, live provider
  lyrics, ffmpeg conversion, n8n workflows, and Windows launcher/folder actions
  have not been exercised by this isolated verification.
- Previously documented Spotify scrape fragility, transliteration quality,
  provider matching limits, and single-element fade remain unchanged.

Do not treat this scoped audit as proof that every possible defect is removed.

## Startup navigation fix (2026-10-08)

The cross-site request guard also rejected the player document when Chrome
opened it from another site/tab. Allow GET/HEAD navigation to the index only
when Fetch Metadata identifies a top-level document navigation. Host and Origin
checks remain enforced; cross-site API calls, non-navigation fetches, iframe
loads, and POST requests remain blocked. Regression tests reproduce the former
403 and cover the narrow exception. Restart the Flask server to load this fix
(`debug=False` means code changes are not automatically reloaded).
