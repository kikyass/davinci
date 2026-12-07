"use strict";

const MODEL_REVISION = "1939ad2a8e416c0acfeecc08a694d14ef25f2231";
const API_PREFIX = "/api/kokoro/" + MODEL_REVISION + "/";
const MUSIC_PREFIX = "/api/music/music-20261207/";
const MODEL_FILES = new Set([
  "config.json",
  "tokenizer.json",
  "tokenizer_config.json",
  "onnx/model_q4.onnx",
  "voices/af_alloy.bin",
  "voices/af_aoede.bin",
  "voices/af_bella.bin",
  "voices/af_heart.bin",
  "voices/af_jessica.bin",
  "voices/af_kore.bin",
  "voices/af_nicole.bin",
  "voices/af_nova.bin",
  "voices/af_river.bin",
  "voices/af_sarah.bin",
  "voices/af_sky.bin",
  "voices/am_adam.bin",
  "voices/am_echo.bin",
  "voices/am_eric.bin",
  "voices/am_fenrir.bin",
  "voices/am_liam.bin",
  "voices/am_michael.bin",
  "voices/am_onyx.bin",
  "voices/am_puck.bin",
  "voices/am_santa.bin",
  "voices/bf_alice.bin",
  "voices/bf_emma.bin",
  "voices/bf_isabella.bin",
  "voices/bf_lily.bin",
  "voices/bm_daniel.bin",
  "voices/bm_fable.bin",
  "voices/bm_george.bin",
  "voices/bm_lewis.bin"
]);
const MUSIC_TRACKS = new Set([
  "tracks/Absent.mp3",
  "tracks/Adventures Begin.mp3",
  "tracks/Air.mp3",
  "tracks/Antique.mp3",
  "tracks/Arbiters Trial.mp3",
  "tracks/Atmospheric Guitar.mp3",
  "tracks/Avocado.mp3",
  "tracks/Ballad.mp3",
  "tracks/Breton.mp3",
  "tracks/Careful.mp3",
  "tracks/Charmed.mp3",
  "tracks/Chill Vibes.mp3",
  "tracks/Chillout.mp3",
  "tracks/Coffee Time.mp3",
  "tracks/Cool Lofi.mp3",
  "tracks/Daydreams.mp3",
  "tracks/Digital Mayham.mp3",
  "tracks/Dreaming.mp3",
  "tracks/Dreamscape.mp3",
  "tracks/Dripping.mp3",
  "tracks/Drum Story.mp3",
  "tracks/Echoes.mp3",
  "tracks/Enjoy.mp3",
  "tracks/Enlivening.mp3",
  "tracks/ESTD.mp3",
  "tracks/Eternity.mp3",
  "tracks/Ethereum.mp3",
  "tracks/Fantasy.mp3",
  "tracks/Feeling Good.mp3",
  "tracks/Getaway.mp3",
  "tracks/Glamorous.mp3",
  "tracks/Harmony.mp3",
  "tracks/Heritage.mp3",
  "tracks/Homely.mp3",
  "tracks/Hopeful.mp3",
  "tracks/Insidious.mp3",
  "tracks/Irish Waltz.mp3",
  "tracks/Knockturnal.mp3",
  "tracks/Legend.mp3",
  "tracks/Longing.mp3",
  "tracks/Loving.mp3",
  "tracks/Lucifer.mp3",
  "tracks/Luxury.mp3",
  "tracks/Memories.mp3",
  "tracks/Metal Is Trash.mp3",
  "tracks/Meticulous.mp3",
  "tracks/Naturally.mp3",
  "tracks/Peaceful.mp3",
  "tracks/Rainy.mp3",
  "tracks/Recovery.mp3",
  "tracks/Relief.mp3",
  "tracks/Revelations.mp3",
  "tracks/Rock Me Now.mp3",
  "tracks/Rogue.mp3",
  "tracks/Sentimental.mp3",
  "tracks/Serenade.mp3",
  "tracks/Serenity.mp3",
  "tracks/Soaked.mp3",
  "tracks/Stadium Rock.mp3",
  "tracks/Swing.mp3",
  "tracks/Syndicate.mp3",
  "tracks/Tariro.mp3",
  "tracks/The Era of Rock.mp3",
  "tracks/There Be Dragons.mp3",
  "tracks/Thoughtful.mp3",
  "tracks/Thrilled.mp3",
  "tracks/Vibing.mp3",
  "tracks/Warm Place.mp3",
  "tracks/Warriors.mp3",
  "tracks/Whistle.mp3",
  "tracks/Your Vibe.mp3"
]);

function assetHeaders(object, contentType) {
  const headers = new Headers({
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff"
  });
  if (object.httpEtag) headers.set("ETag", object.httpEtag);
  if (object.uploaded) headers.set("Last-Modified", object.uploaded.toUTCString());
  return headers;
}

function isNotModified(request, object) {
  const etag = object.httpEtag;
  const ifNoneMatch = request.headers.get("If-None-Match");
  if (ifNoneMatch) {
    return ifNoneMatch.split(",").some((value) => value.trim() === "*" || value.trim() === etag);
  }
  const ifModifiedSince = request.headers.get("If-Modified-Since");
  if (ifModifiedSince && object.uploaded) {
    const since = Date.parse(ifModifiedSince);
    return Number.isFinite(since) && object.uploaded.getTime() <= since + 999;
  }
  return false;
}

function ifRangeMatches(request, object) {
  const ifRange = request.headers.get("If-Range");
  if (!ifRange) return true;
  if (ifRange.startsWith("W/")) return false;
  if (ifRange.startsWith('"')) return ifRange === object.httpEtag;
  const date = Date.parse(ifRange);
  return Number.isFinite(date) && Boolean(object.uploaded) && object.uploaded.getTime() <= date + 999;
}

function parseRange(value, size) {
  if (!value || !value.startsWith("bytes=")) return null;
  const spec = value.slice(6).trim();
  if (spec.includes(",")) return null;
  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match || (!match[1] && !match[2])) return null;

  let offset;
  let length;
  if (!match[1]) {
    const suffix = Number(match[2]);
    if (!Number.isSafeInteger(suffix) || suffix <= 0 || size <= 0) return { unsatisfiable: true };
    length = Math.min(suffix, size);
    offset = size - length;
  } else {
    offset = Number(match[1]);
    if (!Number.isSafeInteger(offset) || offset >= size) return { unsatisfiable: true };
    if (!match[2]) {
      length = size - offset;
    } else {
      const end = Number(match[2]);
      if (!Number.isSafeInteger(end) || end < offset) return { unsatisfiable: true };
      length = Math.min(end, size - 1) - offset + 1;
    }
  }
  return { offset, length };
}

function notFound() {
  return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
}

async function serveR2Object(request, bucket, key, contentType) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }

  const head = await bucket.head(key);
  if (!head) return notFound();
  const headers = assetHeaders(head, contentType);
  if (isNotModified(request, head)) return new Response(null, { status: 304, headers });

  let range = null;
  if (request.method === "GET" && ifRangeMatches(request, head)) {
    range = parseRange(request.headers.get("Range"), head.size);
    if (range?.unsatisfiable) {
      headers.set("Content-Range", "bytes */" + head.size);
      return new Response(null, { status: 416, headers });
    }
  }

  const object = request.method === "HEAD"
    ? head
    : await bucket.get(key, range ? { range: { offset: range.offset, length: range.length } } : undefined);
  if (!object) return notFound();

  if (range && object.range) {
    const offset = object.range.offset;
    const length = object.range.length;
    headers.set("Content-Length", String(length));
    headers.set("Content-Range", "bytes " + offset + "-" + (offset + length - 1) + "/" + head.size);
    return new Response(object.body, { status: 206, headers });
  }

  headers.set("Content-Length", String(head.size));
  return new Response(request.method === "HEAD" ? null : object.body, { status: 200, headers });
}

async function serveModel(request, env, relativePath) {
  if (!MODEL_FILES.has(relativePath)) return notFound();
  const contentType = relativePath.endsWith(".json") ? "application/json; charset=utf-8" : "application/octet-stream";
  return serveR2Object(request, env.KOKORO_MODELS, relativePath, contentType);
}

async function serveMusic(request, env, trackPath) {
  if (!MUSIC_TRACKS.has(trackPath)) return notFound();
  return serveR2Object(request, env.BACKGROUND_MUSIC, trackPath, "audio/mpeg");
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith(API_PREFIX)) {
      let relativePath;
      try {
        relativePath = decodeURIComponent(url.pathname.slice(API_PREFIX.length));
      } catch {
        return notFound();
      }
      return serveModel(request, env, relativePath);
    }
    if (url.pathname.startsWith(MUSIC_PREFIX)) {
      let trackPath;
      try {
        trackPath = decodeURIComponent(url.pathname.slice(MUSIC_PREFIX.length));
      } catch {
        return notFound();
      }
      return serveMusic(request, env, trackPath);
    }
    return env.ASSETS.fetch(request);
  }
};
