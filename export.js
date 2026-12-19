// Voyage View frame-by-frame video export (V67).
// One shared animation clock plus a WebCodecs H.264 encoder muxed to MP4 with
// Mediabunny. Pages fall back to their unchanged MediaRecorder code when the
// browser cannot encode H.264 with WebCodecs.
(function(){
'use strict';

// ---- Tunable export settings ------------------------------------------------
const FPS = 30;
const WEATHER_BITRATE = 3_500_000;   // weather video, variable bitrate target
const VOYAGE_BITRATE = 7_000_000;    // voyage / globe videos, variable bitrate target
const KEYFRAME_INTERVAL_FRAMES = 2 * FPS;
const MAX_ENCODE_QUEUE = 8;          // back-pressure: wait while the encoder holds more frames
const TILE_TIMEOUT_MS = 10000;       // longest wait for map tiles on one frame
const TILE_RETRY_TIMEOUT_MS = 1500;  // shorter wait while tiles keep failing
const VIDEO_WIDTH = 1920, VIDEO_HEIGHT = 1080;
const MEDIABUNNY_URL = 'assets/vendor/mediabunny-1.66.8.min.mjs';
// H.264 High, Main, then Baseline (level 4.0 covers 1920x1080 at 30 fps).
const H264_CODECS = ['avc1.640028', 'avc1.4d0028', 'avc1.42E028'];

const realNow = () => performance.now();

// ---- Shared animation clock -------------------------------------------------
// Normal viewing: real time, exactly as before. During export: the time of the
// frame being drawn (start + n / FPS), independent of how long a frame takes.
const clock = {
 virtualMs: null,
 now(){ return this.virtualMs ?? realNow(); },
 get exporting(){ return this.virtualMs !== null; },
 setFrame(baseMs, n){ this.virtualMs = baseMs + n * 1000 / FPS; return this.virtualMs; },
 release(){ this.virtualMs = null; }
};

class CancelError extends Error { constructor(){ super('Export cancelled.'); this.name = 'CancelError'; } }

let mediabunnyPromise = null;
function loadMediabunny(){
 if(!mediabunnyPromise){
  mediabunnyPromise = import(new URL(MEDIABUNNY_URL, document.baseURI).href)
   .catch(e => { mediabunnyPromise = null; throw e; });
 }
 return mediabunnyPromise;
}

async function pickEncoderConfig(bitrate){
 if(typeof window.VideoEncoder !== 'function' || typeof window.VideoFrame !== 'function') return null;
 for(const codec of H264_CODECS){
  const config = {
   codec, width: VIDEO_WIDTH, height: VIDEO_HEIGHT, bitrate, bitrateMode: 'variable',
   framerate: FPS, latencyMode: 'quality', avc: { format: 'avc' }
  };
  try{
   const support = await VideoEncoder.isConfigSupported(config);
   if(support.supported) return support.config || config;
  }catch(e){}
 }
 return null;
}

// Returns why frame export cannot run, or '' when it can.
async function unsupportedReason(bitrate){
 if(typeof window.VideoEncoder !== 'function') return 'WebCodecs VideoEncoder is not available';
 if(!await pickEncoderConfig(bitrate)) return 'H.264 encoding is not supported';
 try{ await loadMediabunny(); }catch(e){ console.warn('Mediabunny failed to load:', e); return 'the MP4 muxer could not be loaded'; }
 return '';
}

const yieldTask = () => new Promise(resolve => {
 const ch = new MessageChannel(); ch.port1.onmessage = () => resolve(); ch.port2.postMessage(0);
});

// ---- Progress overlay -------------------------------------------------------
let overlay = null;
function ensureOverlay(){
 if(overlay) return overlay;
 const style = document.createElement('style');
 style.textContent = `
.vvx-overlay{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);z-index:100000;width:min(560px,calc(100vw - 32px));
 padding:14px 16px;border-radius:14px;background:rgba(6,18,33,.96);border:1px solid rgba(128,171,220,.32);box-shadow:0 18px 40px rgba(0,0,0,.4);
 color:#eaf4ff;font:500 13px/1.35 Inter,Segoe UI,Roboto,Helvetica,Arial,sans-serif}
.vvx-overlay[hidden]{display:none}
.vvx-head{display:flex;justify-content:space-between;gap:12px;align-items:center;margin-bottom:8px}
.vvx-title{font-weight:700;letter-spacing:.02em}
.vvx-cancel{border:1px solid rgba(255,140,140,.55);background:rgba(120,20,20,.35);color:#ffdede;border-radius:9px;padding:6px 12px;font-family:inherit;font-size:12px;font-weight:600;cursor:pointer}
.vvx-cancel:disabled{opacity:.5;cursor:default}
.vvx-track{height:8px;border-radius:5px;background:rgba(255,255,255,.12);overflow:hidden}
.vvx-bar{height:100%;width:0;background:linear-gradient(90deg,#23a6ee,#70dfff)}
.vvx-stats{display:flex;flex-wrap:wrap;gap:4px 16px;margin-top:8px;color:#a9bed4;font-variant-numeric:tabular-nums}
.vvx-note{margin-top:6px;color:#d9b45d;min-height:0}
.vvx-note:empty{display:none}`;
 document.head.append(style);
 overlay = document.createElement('div');
 overlay.className = 'vvx-overlay'; overlay.hidden = true;
 overlay.setAttribute('role', 'status');
 overlay.innerHTML = '<div class="vvx-head"><span class="vvx-title"></span><button type="button" class="vvx-cancel">Cancel</button></div>'
  + '<div class="vvx-track"><div class="vvx-bar"></div></div>'
  + '<div class="vvx-stats"><span class="vvx-frames"></span><span class="vvx-fps"></span><span class="vvx-eta"></span></div><div class="vvx-note"></div>';
 document.body.append(overlay);
 return overlay;
}
function fmtDuration(s){
 if(!Number.isFinite(s)) return '–';
 s = Math.max(0, Math.round(s));
 return s >= 60 ? Math.floor(s / 60) + ' min ' + String(s % 60).padStart(2, '0') + ' s' : s + ' s';
}

// ---- Export session ---------------------------------------------------------
// createSession() resolves to null when frame export is not possible, so the
// caller can use its MediaRecorder fallback.
async function createSession({ canvas, bitrate, totalFrames, title, totalIsMaximum = false }){
 const config = await pickEncoderConfig(bitrate);
 if(!config) return null;
 let MB;
 try{ MB = await loadMediabunny(); }catch(e){ console.warn('Mediabunny failed to load:', e); return null; }
 if(canvas.width !== VIDEO_WIDTH || canvas.height !== VIDEO_HEIGHT) throw Error('Export canvas must be ' + VIDEO_WIDTH + 'x' + VIDEO_HEIGHT + '.');

 const target = new MB.BufferTarget();
 const output = new MB.Output({ format: new MB.Mp4OutputFormat({ fastStart: 'in-memory' }), target });
 const source = new MB.EncodedVideoPacketSource('avc');
 output.addVideoTrack(source, { frameRate: FPS });
 await output.start();

 let failure = null, muxChain = Promise.resolve(), cancelled = false, closed = false;
 const encoder = new VideoEncoder({
  output(chunk, meta){
   const packet = MB.EncodedPacket.fromEncodedChunk(chunk);
   muxChain = muxChain.then(() => source.add(packet, meta)).catch(e => { failure = failure || e; });
  },
  error(e){ failure = failure || e; }
 });
 encoder.configure(config);

 const ui = ensureOverlay();
 const $ = sel => ui.querySelector(sel);
 const cancelBtn = $('.vvx-cancel');
 $('.vvx-title').textContent = title || 'Exporting video';
 $('.vvx-note').textContent = '';
 $('.vvx-bar').style.width = '0%';
 cancelBtn.disabled = false;
 cancelBtn.onclick = () => { cancelled = true; cancelBtn.disabled = true; $('.vvx-note').textContent = 'Cancelling…'; };
 ui.hidden = false;

 const started = realNow();
 let frames = 0, lastUi = 0, total = totalFrames, note = '';

 function updateUi(force){
  const t = realNow();
  if(!force && t - lastUi < 200) return;
  lastUi = t;
  const secs = (t - started) / 1000, fps = secs > 0 ? frames / secs : 0;
  $('.vvx-frames').textContent = 'Frame ' + frames.toLocaleString('en-US') + ' of ' + (totalIsMaximum ? 'max ' : '') + total.toLocaleString('en-US');
  $('.vvx-fps').textContent = fps ? fps.toFixed(1) + ' frames/s' : '– frames/s';
  $('.vvx-eta').textContent = 'About ' + fmtDuration(fps ? (total - frames) / fps : NaN) + ' left';
  $('.vvx-bar').style.width = Math.min(100, frames / Math.max(1, total) * 100).toFixed(1) + '%';
  if(!cancelled) $('.vvx-note').textContent = note;
 }

 function check(){
  if(failure) throw failure;
  if(cancelled) throw new CancelError();
 }

 async function waitForQueue(){
  while(encoder.encodeQueueSize > MAX_ENCODE_QUEUE){
   await new Promise(resolve => encoder.addEventListener('dequeue', resolve, { once: true }));
   check();
  }
 }

 function shutdown(){
  if(closed) return; closed = true;
  ui.hidden = true; cancelBtn.onclick = null;
 }

 const session = {
  fps: FPS,
  get frames(){ return frames; },
  get cancelled(){ return cancelled; },
  check,
  setNote(text){ note = text || ''; updateUi(true); },
  setTotal(n){ total = n; },
  // Encode the canvas as frame number `frames`. The frame is closed straight after encode().
  async addFrame(){
   check();
   await waitForQueue();
   const frame = new VideoFrame(canvas, { timestamp: Math.round(frames * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
   try{ encoder.encode(frame, { keyFrame: frames % KEYFRAME_INTERVAL_FRAMES === 0 }); }
   finally{ frame.close(); }
   frames++;
   updateUi(false);
   await yieldTask();
   check();
  },
  async finish(){
   check();
   $('.vvx-note').textContent = 'Finishing MP4…'; cancelBtn.disabled = true;
   await encoder.flush();
   await muxChain;
   if(failure) throw failure;
   encoder.close();
   await output.finalize();
   const seconds = (realNow() - started) / 1000;
   shutdown();
   return { blob: new Blob([target.buffer], { type: 'video/mp4' }), frames, seconds, codec: config.codec };
  },
  async abort(){
   shutdown();
   try{ if(encoder.state !== 'closed') encoder.close(); }catch(e){}
   try{ await output.cancel(); }catch(e){}
  }
 };
 updateUi(true);
 return session;
}

function download(blob, filename){
 const url = URL.createObjectURL(blob), a = document.createElement('a');
 a.href = url; a.download = filename;
 document.body.append(a); a.click();
 setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

function describeResult(r){
 return r.frames + ' frames · ' + (r.frames / FPS).toFixed(1) + ' s · ' + (r.blob.size / 1048576).toFixed(1) + ' MB · exported in ' + fmtDuration(r.seconds);
}

window.VVClock = clock;
window.VVExport = {
 FPS, WEATHER_BITRATE, VOYAGE_BITRATE, TILE_TIMEOUT_MS, TILE_RETRY_TIMEOUT_MS,
 CancelError, createSession, unsupportedReason, download, describeResult, yieldTask, realNow
};
})();
