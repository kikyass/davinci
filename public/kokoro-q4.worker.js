"use strict";

const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
const MODEL_REVISION = "1939ad2a8e416c0acfeecc08a694d14ef25f2231";
const RUNTIMES = [
  "https://cdn.jsdelivr.net/npm/kokoro-js@1.2.1/dist/kokoro.web.js",
  "https://unpkg.com/kokoro-js@1.2.1/dist/kokoro.web.js"
];
const VOICES = new Set([
  "af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky",
  "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa",
  "bf_alice", "bf_emma", "bf_isabella", "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis"
]);

let kokoro = null;
let loadPromise = null;
let modelFetchInstalled = false;
const cancelled = new Set();

function send(type, requestId, details, transfer) {
  self.postMessage(Object.assign({ type: type, requestId: requestId }, details || {}), transfer || []);
}

async function importKokoro() {
  const failures = [];
  for (const url of RUNTIMES) {
    try {
      const runtime = await import(url);
      if (typeof runtime.KokoroTTS?.from_pretrained !== "function") throw new Error("Kokoro loader is unavailable");
      return runtime.KokoroTTS;
    } catch (error) {
      failures.push(new URL(url).hostname + ": " + String(error?.message || error));
    }
  }
  throw new Error("Kokoro runtime could not load. " + failures.join(" · "));
}

function installSameOriginModelProxy() {
  if (modelFetchInstalled) return;
  modelFetchInstalled = true;
  const originalFetch = globalThis.fetch.bind(globalThis);
  const modelPrefix = "/" + MODEL_ID + "/resolve/";
  globalThis.fetch = function (input, init) {
    let request;
    try {
      request = new Request(input, init);
    } catch {
      return originalFetch(input, init);
    }
    let url;
    try {
      url = new URL(request.url);
    } catch {
      return originalFetch(request);
    }
    if (url.hostname !== "huggingface.co" || !url.pathname.startsWith(modelPrefix)) {
      return originalFetch(request);
    }

    const resolved = url.pathname.slice(modelPrefix.length);
    const slash = resolved.indexOf("/");
    if (slash < 1 || slash === resolved.length - 1) return originalFetch(request);
    const assetPath = resolved.slice(slash + 1);
    const proxied = new URL("/api/kokoro/" + MODEL_REVISION + "/" + assetPath, self.location.origin);
    proxied.search = url.search;
    return originalFetch(new Request(proxied.toString(), request));
  };
}

async function loadModel(requestId) {
  if (kokoro) return kokoro;
  if (!loadPromise) {
    loadPromise = (async function () {
      send("progress", requestId, { percent: 2, message: "Loading Kokoro Q4 runtime…" });
      installSameOriginModelProxy();
      const KokoroTTS = await importKokoro();
      send("progress", requestId, { percent: 5, message: "Downloading Kokoro Q4 model weights…" });
      kokoro = await KokoroTTS.from_pretrained(MODEL_ID, {
        dtype: "q4",
        device: "wasm",
        progress_callback: function (info) {
          const raw = Number(info?.progress);
          send("progress", requestId, {
            percent: Number.isFinite(raw) ? Math.max(5, Math.min(65, 5 + raw * .6)) : 5,
            message: [info?.status, info?.file].filter(Boolean).join(" · ") || "Loading model weights…"
          });
        }
      });
      return kokoro;
    })();
  }
  try {
    return await loadPromise;
  } catch (error) {
    loadPromise = null;
    kokoro = null;
    throw error;
  }
}

function splitText(text, maxCharacters) {
  const normalized = String(text || "").replace(/\s+/gu, " ").trim();
  if (!normalized) return [];
  const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/gu) || [normalized];
  const chunks = [];
  let pending = "";
  function addLongSentence(sentence) {
    const words = sentence.trim().split(/\s+/u);
    let piece = "";
    words.forEach(function (word) {
      if (piece && piece.length + word.length + 1 > maxCharacters) {
        chunks.push(piece);
        piece = word;
      } else {
        piece += (piece ? " " : "") + word;
      }
    });
    if (piece) pending = piece;
  }
  sentences.forEach(function (raw) {
    const sentence = raw.trim();
    if (!sentence) return;
    const joined = pending ? pending + " " + sentence : sentence;
    if (joined.length <= maxCharacters) {
      pending = joined;
      return;
    }
    if (pending) chunks.push(pending);
    pending = "";
    if (sentence.length > maxCharacters) addLongSentence(sentence);
    else pending = sentence;
  });
  if (pending) chunks.push(pending);
  return chunks;
}

function getSamples(output) {
  const source = output?.audio?.data ?? output?.audio ?? output?.data ?? output;
  if (source instanceof Float32Array) return source;
  if (source instanceof Float64Array) return Float32Array.from(source);
  if (source instanceof ArrayBuffer) return new Float32Array(source);
  if (ArrayBuffer.isView(source)) return Float32Array.from(source);
  throw new Error("Kokoro returned audio in an unsupported format.");
}

function makeWav(samples, sampleRate, gainPercent) {
  let peak = 0;
  for (let i = 0; i < samples.length; i++) {
    const value = Number.isFinite(samples[i]) ? Math.abs(samples[i]) : 0;
    if (value > peak) peak = value;
  }
  const requested = Math.max(.6, Math.min(1.4, Number(gainPercent) / 100 || 1));
  const scale = peak > 0 ? Math.min(requested, .98 / peak) : requested;
  const bytes = new ArrayBuffer(44 + samples.length * 2);
  const view = new DataView(bytes);
  function writeString(offset, value) { for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i)); }
  writeString(0, "RIFF"); view.setUint32(4, 36 + samples.length * 2, true); writeString(8, "WAVE");
  writeString(12, "fmt "); view.setUint32(16, 16, true); view.setUint16(20, 1, true);
  view.setUint16(22, 1, true); view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); writeString(36, "data");
  view.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const value = Math.max(-1, Math.min(1, (Number.isFinite(samples[i]) ? samples[i] : 0) * scale));
    view.setInt16(44 + i * 2, Math.round(value * 32767), true);
  }
  return bytes;
}

async function generate(message) {
  const requestId = message.requestId;
  try {
    const voice = VOICES.has(message.voice) ? message.voice : "af_heart";
    const speed = Math.max(.6, Math.min(1.4, Number(message.speed) || 1.2));
    const chunks = splitText(message.text, 380);
    if (!chunks.length) throw new Error("Add narration text before generating speech.");
    const model = await loadModel(requestId);
    if (cancelled.has(requestId)) { cancelled.delete(requestId); send("cancelled", requestId); return; }
    const outputs = [];
    let sampleRate = 24000;
    for (let i = 0; i < chunks.length; i++) {
      if (cancelled.has(requestId)) { cancelled.delete(requestId); send("cancelled", requestId); return; }
      send("progress", requestId, { percent: 66 + Math.floor(i / chunks.length * 32), message: "Speaking part " + (i + 1) + " of " + chunks.length + "…" });
      const output = await model.generate(chunks[i], { voice: voice, speed: speed });
      if (cancelled.has(requestId)) { cancelled.delete(requestId); send("cancelled", requestId); return; }
      const currentRate = Number(output?.sampling_rate || output?.samplingRate || 24000);
      if (i && currentRate !== sampleRate) throw new Error("Kokoro returned inconsistent audio sample rates.");
      sampleRate = currentRate;
      const samples = getSamples(output);
      if (!samples.length) throw new Error("Kokoro returned an empty audio part. No narration file was created.");
      outputs.push(samples);
      send("progress", requestId, { percent: 66 + Math.floor((i + 1) / chunks.length * 32), message: "Generated part " + (i + 1) + " of " + chunks.length + "." });
    }
    const gapSamples = Math.round(sampleRate * .12);
    const totalSamples = outputs.reduce(function (sum, part) { return sum + part.length; }, 0) + gapSamples * Math.max(0, outputs.length - 1);
    const combined = new Float32Array(totalSamples);
    let offset = 0;
    outputs.forEach(function (part, index) {
      combined.set(part, offset);
      offset += part.length;
      if (index < outputs.length - 1) offset += gapSamples;
    });
    const wav = makeWav(combined, sampleRate, message.gain);
    if (cancelled.has(requestId)) { cancelled.delete(requestId); send("cancelled", requestId); return; }
    send("complete", requestId, { wav: wav, sampleRate: sampleRate, chunks: chunks.length }, [wav]);
  } catch (error) {
    cancelled.delete(requestId);
    send("error", requestId, { message: String(error?.message || error || "Kokoro speech generation failed.") });
  }
}

self.addEventListener("message", function (event) {
  const message = event.data || {};
  if (message.type === "cancel") {
    cancelled.add(message.requestId);
    return;
  }
  if (message.type === "generate") generate(message);
});
