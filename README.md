# Voyage View Fast Canvas V68 — Voyage View 2.0 Auto Pause

Changes from V67:
- Voyage View 2.0: Auto pauses after 5 full rounds (constant `AUTO_PAUSE_ROUNDS`), so an open tab no longer keeps the map rendering in the background. It stops on the closing globe, the same view Auto starts with, and the Pause button shows Resume.
- A new 5-round countdown starts when the tab is opened, when Auto is pressed, after Export Video, when Update voyage is saved, and on Resume after an automatic pause. Update voyage also restarts Auto if it had paused itself; a manual Pause is left alone.
- Also includes the weather scene updates committed after V67.

Unchanged:
- Auto camera timeline, speeds and export
- Manual Pause / Resume and the other view buttons (Globe keeps spinning until paused)
- localStorage keys and data format

Validation:
- JavaScript syntax check passed.
- Tested on localhost with the round count temporarily set to 1: Auto paused at the end of the round and the map stopped redrawing; Update voyage and Resume each started a new countdown that paused again after one round; manual Pause / Resume unchanged; no page errors.

## V67 — Frame-by-Frame Video Export

Changes from V66:
- Video export no longer records the screen in real time (`canvas.captureStream` + `MediaRecorder`). Every frame is drawn completely, then encoded, so videos have no dropped or doubled frames.
- Applies to the Voyage (route map) and Weather videos. Voyage View 2.0 (globe) keeps real-time recording: rendering every globe frame completely was much slower than recording.
- New `export.js`:
  - One shared animation clock (`VVClock`). In the browser it is real time, as before. During export it is frame n / 30 s.
  - WebCodecs `VideoEncoder`: H.264 (High, then Main, then Baseline), 1920×1080, 30 fps, variable bitrate, keyframe every 2 s.
  - MP4 muxing with Mediabunny 1.66.8 (MPL-2.0), stored in `assets/vendor/` so export does not depend on a CDN.
  - Memory: each `VideoFrame` is closed straight after `encode()`; export waits while `encodeQueueSize` is above 8.
  - Progress panel: frame X of Y, frames per second, estimated time left, and a Cancel button.
- Bitrate constants at the top of `export.js`: `WEATHER_BITRATE` (3.5 Mbit/s) and `VOYAGE_BITRATE` (7 Mbit/s, Voyage).
- Voyage (route map): each frame waits until the raster tiles it shows have loaded or failed (timeout `TILE_TIMEOUT_MS`, 10 s; 1.5 s while tiles keep failing). The position pulse follows the shared clock.
- Weather: frame n is drawn at n / 30 s. Waves, clouds, lanterns and transitions already depend only on that time.
- Voyage and Weather export files are always `.mp4` (H.264).
- Weather: lightning during thunderstorms flashes twice as often (every 3.4 s instead of 6.8 s, constant `LIGHTNING_INTERVAL`). The flash itself is unchanged.
- Less background work: the Voyage route map no longer redraws every 0.8 s while it is hidden behind the Weather or Voyage View 2.0 tab. It redraws as soon as the tab is opened.
- Fallback: if `VideoEncoder` is missing, H.264 is not supported, or the MP4 muxer cannot load, the previous MediaRecorder export runs unchanged.

Unchanged:
- localStorage keys and data format (voyage data, weather offset, Christmas setting, camera preferences, fleet data, tile usage)
- RTZ import parser
- Coordinate parser
- Web Mercator projection
- Route order
- Route progress/rhumb calculations
- Marine Map tile stack
- Camera/flyover timeline and timings
- Weather artwork, forecast logic and export checks
- Voyage View 2.0: display and real-time video export (code identical to V66)
- Video resolution (1920×1080) and file names (apart from the extension)
- Normal browser viewing and preview

Validation:
- JavaScript syntax check passed.
- Tested on localhost in Chromium 158 (headless, software WebGL).
- ffprobe: Voyage and Weather videos are H.264 High in MP4, 1920×1080, 30 fps, with the expected frame counts and durations.
- Frame-to-frame analysis: no duplicated frames and no unexpected jumps; still frames from start, middle and end checked.
- Fallback tested with WebCodecs disabled.
- Test exports: Voyage 78 s / 2,340 frames in 46 s (29.2 MB); Weather 60 s / 1,800 frames in 41 s (24.8 MB).
- The same tests with the old real-time recording produced 2,095 and 1,505 frames instead, with doubled frames.
- Voyage View 2.0 display and real-time export checked after the change.
- Saved localStorage from V66 loads unchanged in V67.
