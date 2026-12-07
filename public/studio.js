(function () {
  "use strict";

  var $ = function (selector) { return document.querySelector(selector); };
  var $$ = function (selector) { return Array.prototype.slice.call(document.querySelectorAll(selector)); };
  var elements = {
    sermonSearch: $("#sermon-search"), sermonPicks: $("#sermon-picks"), selectedSermon: $("#selected-sermon"),
    title: $("#script-title"), script: $("#script-text"), scriptStats: $("#script-stats"),
    destinations: $$("[data-destination]"), destinationSummary: $("#destination-summary"),
    narrationFile: $("#narration-file"), narrationName: $("#narration-name"), narration: $("#narration-audio"),
    visualFiles: $("#visual-files"), visualName: $("#visual-name"), musicFile: $("#music-file"), musicName: $("#music-name"),
    music: $("#music-audio"), musicLibrary: $("#music-library"), musicVolume: $("#music-volume"), musicVolumeValue: $("#music-volume-value"),
    ttsVoice: $("#tts-voice"), ttsSpeed: $("#tts-speed"), ttsSpeedValue: $("#tts-speed-value"), ttsGain: $("#tts-gain"), ttsGainValue: $("#tts-gain-value"),
    generateTts: $("#generate-tts"), cancelTts: $("#cancel-tts"), downloadNarration: $("#download-narration"), ttsProgress: $("#tts-progress"), ttsStatus: $("#tts-status"),
    metadataProfile: $("#metadata-platform"), postSegment: $("#post-segment"), postTitle: $("#post-title"), postDescription: $("#post-description"), postHashtags: $("#post-hashtags"), segmentMetadataNote: $("#segment-metadata-note"),
    outputProfile: $("#output-profile"), resolution: $("#output-resolution"), scope: $("#render-scope"), section: $("#render-section"), canvas: $("#video-canvas"),
    stage: $("#preview-stage"), sceneReadout: $("#scene-readout"), timeReadout: $("#time-readout"),
    captionsEnabled: $("#captions-enabled"), outro: $("#outro-seconds"), outroValue: $("#outro-value"),
    renderButton: $("#render-video"), stopButton: $("#stop-render"), downloadVideo: $("#download-video"),
    renderHint: $("#render-hint"), renderStatus: $("#render-progress"), renderLabel: $("#render-progress-label"),
    renderTime: $("#render-progress-time"), renderBar: $("#render-progress-bar"), exportNote: $("#export-note"),
    previewState: $("#preview-state"), previewPlay: $("#preview-play"), captionPreview: $("#caption-preview"),
    captionNote: $("#caption-note"), saveState: $("#save-state"), downloadSegmentMetadata: $("#download-segment-metadata")
  };

  var profiles = {
    "youtube-full": { label: "YouTube video", ratio: "landscape", filename: "youtube-video" },
    "youtube-shorts": { label: "YouTube Shorts", ratio: "portrait", filename: "youtube-shorts" },
    "facebook-reels": { label: "Facebook Reels", ratio: "portrait", filename: "facebook-reels" },
    "tiktok": { label: "TikTok", ratio: "portrait", filename: "tiktok" },
    "instagram-reels": { label: "Instagram Reels", ratio: "portrait", filename: "instagram-reels" }
  };
  var profileKeys = Object.keys(profiles);
  var kokoroVoices = new Set(["af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore", "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky", "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael", "am_onyx", "am_puck", "am_santa", "bf_alice", "bf_emma", "bf_isabella", "bf_lily", "bm_daniel", "bm_fable", "bm_george", "bm_lewis"]);
  var records = [];
  var selectedSermonNumber = "";
  var pendingSectionIndex = null;
  var metadataByProfile = {};
  var activeSermonSegments = [];
  var activeSermonVideoTags = [];
  var youtubeChaptersAuto = false;
  var lastMetadataProfile = "youtube-full";
  var lastMetadataSegmentIndex = 0;
  var cachedProject = {};
  var scenes = [];
  var musicRecommendations = {};
  var musicTracks = [];
  var selectedMusicTrack = "";
  var musicSelectionMode = "recommendation";
  var cues = [];
  var scriptDuration = 30;
  var videoDuration = 40;
  var renderRange = { start: 0, end: 30 };
  var renderContentDuration = 30;
  var renderDuration = 40;
  var previewRange = { start: 0, end: 30 };
  var previewContentDuration = 30;
  var previewDuration = 40;
  var visualAssets = [];
  var visualUrls = [];
  var narrationUrl = "";
  var musicUrl = "";
  var coverImage = new Image();
  var ctx = elements.canvas.getContext("2d");
  var previewFrame = 0;
  var previewStart = 0;
  var previewOffset = 0;
  var previewRunning = false;
  var previewOutro = false;
  var audioContext = null;
  var audioDestination = null;
  var narrationSource = null;
  var narrationGain = null;
  var musicSource = null;
  var musicGain = null;
  var recorder = null;
  var recorderChunks = [];
  var renderStartedAt = 0;
  var renderTimer = 0;
  var renderInterval = 0;
  var priorDownloadUrl = "";
  var ttsWorker = null;
  var ttsRequestId = 0;
  var ttsBusy = false;

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("en").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function wordCount(value) {
    var text = String(value || "").trim();
    return text ? text.split(/\s+/).length : 0;
  }

  function setStatus(message, state) {
    elements.saveState.textContent = message;
    elements.saveState.classList.toggle("saving", state === "saving");
  }

  function saveProject() {
    var project = {
      selectedSermonNumber: selectedSermonNumber,
      title: elements.title.value,
      script: elements.script.value,
      outputProfile: elements.outputProfile.value,
      resolution: elements.resolution.value,
      scope: elements.scope.value,
      section: elements.section.value,
      metadataSegment: elements.postSegment.value,
      metadataProfile: elements.metadataProfile.value,
      metadataByProfile: metadataByProfile,
      destinations: elements.destinations.filter(function (input) { return input.checked; }).map(function (input) { return input.dataset.destination; }),
      captions: elements.captionsEnabled.checked,
      outro: elements.outro.value,
      musicVolume: elements.musicVolume.value,
      musicTrack: selectedMusicTrack,
      musicMode: musicSelectionMode,
      ttsModel: "q4",
      ttsVoice: elements.ttsVoice.value,
      ttsSpeed: elements.ttsSpeed.value,
      ttsGain: elements.ttsGain.value
    };
    try {
      localStorage.setItem("dvs-broadcast-project-v1", JSON.stringify(project));
      cachedProject = project;
      setStatus("Saved in this browser", "saved");
    } catch (error) {
      setStatus("Could not save this draft", "error");
    }
  }

  function restoreProject() {
    try { return JSON.parse(localStorage.getItem("dvs-broadcast-project-v1") || "{}"); }
    catch (error) { return {}; }
  }

  function metadataSegmentKey(scene, index) {
    return slug(scene.heading || "segment") + "-" + String(index + 1).padStart(2, "0");
  }

  function defaultSegmentTags(scene) {
    var ignored = new Set(["and", "are", "for", "from", "into", "that", "the", "this", "what", "when", "where", "which", "who", "why", "with", "you", "your"]);
    var words = normalize(scene.heading || "").split(/[^a-z0-9]+/).filter(function (word) { return word.length > 2 && !ignored.has(word); });
    var topic = words.slice(0, 5).map(function (word) { return word.charAt(0).toUpperCase() + word.slice(1); }).join("");
    return [topic ? "#" + topic : "", "#BibleStudy", "#DaVinciScriptures"].filter(Boolean).join(" ");
  }

  function archiveSegmentForScene(scene, index) {
    var segment = activeSermonSegments[index];
    return segment && normalize(segment.heading) === normalize(scene.heading) ? segment : null;
  }

  function fullSegmentDescription(scene, index) {
    var text = String(scene.text || "").trim();
    var segment = archiveSegmentForScene(scene, index);
    var isIntro = segment ? segment.intro === true : normalize(scene.heading) === "introduction";
    return isIntro || !text ? text : scene.heading + "\n\n" + text;
  }

  function defaultSegmentMetadata(scene, index) {
    var heading = scene.heading || "Segment " + (index + 1);
    var base = elements.title.value.trim();
    var title = base && normalize(heading) !== normalize(base) ? base + " — " + heading : heading;
    var segment = archiveSegmentForScene(scene, index);
    var segmentText = fullSegmentDescription(scene, index);
    return {
      title: title.slice(0, 150),
      description: segmentText || (base ? "A short segment from " + base + "." : heading + "."),
      hashtags: segment && Array.isArray(segment.tags) ? segment.tags.join(" ") : defaultSegmentTags(scene)
    };
  }

  function metadataFor(profileKey, segmentIndex) {
    var key = profileKey || elements.metadataProfile.value;
    if (!metadataByProfile[key] || typeof metadataByProfile[key] !== "object") metadataByProfile[key] = { title: elements.title.value, description: "", hashtags: "" };
    var profileMeta = metadataByProfile[key];
    if (key === "youtube-full" || !scenes.length) return profileMeta;
    if (!profileMeta.segments || typeof profileMeta.segments !== "object") profileMeta.segments = {};
    var index = Math.max(0, Math.min(Number(segmentIndex) || 0, scenes.length - 1));
    var scene = scenes[index];
    var sceneKey = metadataSegmentKey(scene, index);
    if (!profileMeta.segments[sceneKey]) {
      var oldPrefix = slug(scene.heading || "segment") + "-";
      var oldKey = Object.keys(profileMeta.segments).find(function (candidate) { return candidate.indexOf(oldPrefix) === 0; });
      if (oldKey) profileMeta.segments[sceneKey] = profileMeta.segments[oldKey];
      else profileMeta.segments[sceneKey] = defaultSegmentMetadata(scene, index);
    }
    if (!profileMeta.segments[sceneKey] || typeof profileMeta.segments[sceneKey] !== "object") {
      profileMeta.segments[sceneKey] = defaultSegmentMetadata(scene, index);
    }
    var saved = profileMeta.segments[sceneKey];
    var fullDescription = fullSegmentDescription(scene, index);
    if (saved.description && fullDescription && saved.description.length < fullDescription.length && fullDescription.indexOf(saved.description) !== -1) {
      saved.description = fullDescription;
    }
    var sourceSegment = archiveSegmentForScene(scene, index);
    if (sourceSegment && Array.isArray(sourceSegment.tags) && saved.hashtags === defaultSegmentTags(scene)) {
      saved.hashtags = sourceSegment.tags.join(" ");
    }
    return profileMeta.segments[sceneKey];
  }

  function selectedMetadataSegmentIndex() {
    return Math.max(0, Math.min(Number(elements.postSegment.value || 0), Math.max(0, scenes.length - 1)));
  }

  function currentMetadata() {
    return metadataFor(elements.metadataProfile.value, selectedMetadataSegmentIndex());
  }

  function saveVisibleMetadata(profileKey, segmentIndex) {
    var key = profileKey || elements.metadataProfile.value;
    var meta = metadataFor(key, segmentIndex == null ? selectedMetadataSegmentIndex() : segmentIndex);
    meta.title = key === "youtube-full" ? fullVideoTitle(elements.postTitle.value) : elements.postTitle.value;
    meta.description = elements.postDescription.value;
    meta.hashtags = elements.postHashtags.value;
  }

  function showMetadata() {
    var key = elements.metadataProfile.value;
    var index = selectedMetadataSegmentIndex();
    var meta = metadataFor(key, index);
    elements.postTitle.value = meta.title || (key === "youtube-full" ? fullVideoTitle(elements.title.value) : elements.title.value);
    elements.postDescription.value = meta.description || "";
    elements.postHashtags.value = meta.hashtags || "";
    elements.postSegment.disabled = key === "youtube-full" || !scenes.length;
    elements.downloadSegmentMetadata.disabled = key === "youtube-full" || !scenes.length;
    elements.segmentMetadataNote.textContent = key === "youtube-full"
      ? "Full-video descriptions list estimated chapter times and section titles. Load narration audio to refine the timing."
      : "Each sermon segment has its own title, full-text description, and tags. Edits save by segment and platform.";
    lastMetadataProfile = key;
    lastMetadataSegmentIndex = index;
  }

  function defaultDescription(text) {
    var paragraphs = String(text || "").split(/\n{2,}/).map(function (part) { return part.trim(); }).filter(Boolean);
    var opening = paragraphs[0] || "";
    return opening.length > 380 ? opening.slice(0, 377).replace(/\s+\S*$/, "") + "…" : opening;
  }

  function fullVideoTitle(title) {
    var value = String(title || "").trim().replace(/\s+\(Full Video\)$/i, "").trim();
    return value ? value + " (Full Video)" : "";
  }

  function chapterTime(seconds) {
    var safe = Math.max(0, Math.floor(Number(seconds) || 0));
    var hours = Math.floor(safe / 3600);
    var minutes = Math.floor((safe % 3600) / 60);
    var remainder = safe % 60;
    return hours
      ? String(hours) + ":" + String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0")
      : String(Math.floor(safe / 60)).padStart(2, "0") + ":" + String(remainder).padStart(2, "0");
  }

  function chapterDescription() {
    return scenes.map(function (scene) {
      return chapterTime(scene.start) + ": " + (scene.heading || "The message");
    }).join("\n");
  }

  function refreshChapterDescription() {
    var meta = metadataByProfile["youtube-full"];
    if (!youtubeChaptersAuto || !meta || !scenes.length) return;
    meta.description = chapterDescription();
    if (elements.metadataProfile.value === "youtube-full") elements.postDescription.value = meta.description;
  }

  function restoreSermonMetadata(sermon) {
    var full = metadataByProfile["youtube-full"];
    if (!full || typeof full !== "object") full = metadataByProfile["youtube-full"] = {};
    full.title = fullVideoTitle(full.title || elements.title.value || sermon.title);
    if (!full.hashtags) full.hashtags = activeSermonVideoTags.join(" ");
    var generatedDescription = defaultDescription(sermon.text);
    var chapters = chapterDescription();
    youtubeChaptersAuto = !full.description || full.description === generatedDescription || full.description === chapters;
    if (youtubeChaptersAuto) full.description = chapters;
  }

  function setSelectedSermon(sermon) {
    selectedSermonNumber = sermon.number;
    activeSermonSegments = Array.isArray(sermon.segments) ? sermon.segments : [];
    activeSermonVideoTags = Array.isArray(sermon.videoTags) ? sermon.videoTags : [];
    youtubeChaptersAuto = true;
    elements.title.value = sermon.title;
    elements.script.value = sermon.title + (sermon.text ? "\n\n" + sermon.text : "");
    elements.selectedSermon.textContent = "SERMON " + sermon.number + " · " + sermon.category + (sermon.version ? " · " + sermon.version : "");
    metadataByProfile = {};
    profileKeys.forEach(function (key) {
      metadataByProfile[key] = {
        title: key === "youtube-full" ? fullVideoTitle(sermon.title) : sermon.title,
        description: "",
        hashtags: key === "youtube-full" ? activeSermonVideoTags.join(" ") : ""
      };
    });
    elements.metadataProfile.value = elements.outputProfile.value;
    lastMetadataProfile = elements.metadataProfile.value;
    musicSelectionMode = "recommendation";
    loadRecommendedMusic("", "recommendation");
    elements.sermonPicks.hidden = true;
    elements.sermonSearch.value = "";
    updateScript();
    showMetadata();
    applyRecommendedMusicForSermon();
    saveProject();
  }

  function renderSermonPicks() {
    var query = normalize(elements.sermonSearch.value).trim();
    if (!query) {
      elements.sermonPicks.hidden = true;
      elements.sermonPicks.innerHTML = "";
      return;
    }
    var terms = query.split(/\s+/);
    var found = records.filter(function (item) { return terms.every(function (term) { return item.searchText.indexOf(term) !== -1; }); }).slice(0, 9);
    if (!found.length) {
      elements.sermonPicks.innerHTML = '<div class="pick-empty">No sermons match that search.</div>';
    } else {
      elements.sermonPicks.innerHTML = found.map(function (item) {
        return '<button class="sermon-pick" type="button" data-sermon="' + escapeHtml(item.number) + '"><span class="pick-number">№ ' + escapeHtml(item.number) + '</span><strong>' + escapeHtml(item.title) + '</strong><small>' + escapeHtml(item.category) + '</small></button>';
      }).join("");
    }
    elements.sermonPicks.hidden = false;
  }

  function isHeading(text) {
    var line = String(text || "").trim();
    return line.length > 0 && line === line.toLocaleUpperCase("en") && /[A-Z]/.test(line);
  }

  function splitTextSections(text) {
    var lines = String(text || "").replace(/\r\n?/g, "\n").split("\n");
    var output = [];
    var current = { heading: "Introduction", text: "" };
    var pendingLines = [];
    var firstContentLine = true;
    var paragraphBreak = false;
    function flushLines() {
      if (pendingLines.length) {
        current.text += (current.text ? (paragraphBreak ? "\n\n" : "\n") : "") + pendingLines.join("\n");
        pendingLines = [];
        paragraphBreak = false;
      }
    }
    lines.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) {
        flushLines();
        if (current.text) paragraphBreak = true;
        return;
      }
      if (line.charAt(0) === "#") return;
      var isVideoTitle = firstContentLine && normalize(line) === normalize(elements.title.value.trim());
      firstContentLine = false;
      if (isHeading(line) && !isVideoTitle) {
        flushLines();
        if (current.text.trim()) {
          var hasArchiveIntro = activeSermonSegments.length && activeSermonSegments[0].intro === true;
          if (output.length || hasArchiveIntro || !activeSermonSegments.length) {
            output.push(current);
          } else {
            current = { heading: line, text: current.text.trim() };
            paragraphBreak = true;
            return;
          }
        }
        current = { heading: line, text: "" };
        paragraphBreak = false;
      } else {
        pendingLines.push(line);
      }
    });
    flushLines();
    if (current.text.trim()) output.push(current);
    if (!output.length) output.push({ heading: "The message", text: String(text || "").trim() });
    return output;
  }

  function captionChunks(text) {
    var sentences = String(text || "").replace(/\s+/g, " ").match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g) || [];
    var output = [];
    sentences.forEach(function (sentence) {
      var words = sentence.trim().split(/\s+/).filter(Boolean);
      for (var i = 0; i < words.length; i += 12) {
        output.push(words.slice(i, i + 12).join(" "));
      }
    });
    return output;
  }

  function getNarrationDuration() {
    if (elements.narration.src && Number.isFinite(elements.narration.duration) && elements.narration.duration > 0) return elements.narration.duration;
    var rate = Math.max(.6, Number(elements.ttsSpeed.value) || 1.2);
    return Math.max(6, wordCount(narrationText()) / (130 * rate / 60));
  }

  function refreshSectionSelector() {
    var previous = pendingSectionIndex == null ? Number(elements.section.value || 0) : pendingSectionIndex;
    var options = scenes.map(function (scene, index) {
      return '<option value="' + index + '">' + escapeHtml(scene.heading || "Section " + (index + 1)) + '</option>';
    }).join("") || '<option value="0">Introduction</option>';
    elements.section.innerHTML = options;
    elements.postSegment.innerHTML = options;
    elements.section.value = String(Math.min(previous, Math.max(0, scenes.length - 1)));
    var metadataIndex = Math.min(Number(elements.postSegment.value || elements.section.value || 0), Math.max(0, scenes.length - 1));
    elements.postSegment.value = String(metadataIndex);
    pendingSectionIndex = null;
    elements.section.disabled = elements.outputProfile.value === "youtube-full" || !scenes.length;
    elements.postSegment.disabled = elements.metadataProfile.value === "youtube-full" || !scenes.length;
  }

  function updateRenderRanges() {
    var chosenIndex = Math.max(0, Math.min(Number(elements.section.value || 0), scenes.length - 1));
    var chosenScene = scenes[chosenIndex] || { start: 0, end: scriptDuration };
    var isSegmentOutput = elements.outputProfile.value !== "youtube-full" && scenes.length > 0;
    renderRange = isSegmentOutput ? { start: chosenScene.start, end: chosenScene.end, index: chosenIndex } : { start: 0, end: scriptDuration, index: -1 };
    renderContentDuration = Math.max(.2, renderRange.end - renderRange.start);
    renderDuration = renderContentDuration + Number(elements.outro.value || 0);
    previewRange = renderRange;
    previewContentDuration = renderContentDuration;
    previewDuration = renderDuration;
    videoDuration = scriptDuration + Number(elements.outro.value || 0);
  }

  function rebuildTimeline() {
    scenes = splitTextSections(elements.script.value);
    var totalWords = scenes.reduce(function (sum, scene) { return sum + Math.max(1, wordCount(scene.text)); }, 0);
    scriptDuration = getNarrationDuration();
    cues = [];
    var cursor = 0;
    scenes.forEach(function (scene, sceneIndex) {
      scene.wordCount = Math.max(1, wordCount(scene.text));
      scene.start = cursor;
      scene.duration = scriptDuration * scene.wordCount / Math.max(1, totalWords);
      scene.end = cursor + scene.duration;
      var bits = captionChunks(scene.text || scene.heading);
      if (!bits.length) bits = [scene.heading];
      var sceneWords = bits.map(wordCount);
      var totalSceneWords = sceneWords.reduce(function (sum, count) { return sum + Math.max(1, count); }, 0);
      var cueCursor = scene.start;
      bits.forEach(function (caption, index) {
        var duration = scene.duration * Math.max(1, sceneWords[index]) / totalSceneWords;
        cues.push({ start: cueCursor, end: cueCursor + duration, text: caption, scene: sceneIndex });
        cueCursor += duration;
      });
      cursor += scene.duration;
    });
    refreshSectionSelector();
    updateRenderRanges();
    elements.scriptStats.textContent = wordCount(elements.script.value).toLocaleString() + " words · " + scenes.length + " segments";
    elements.outroValue.textContent = elements.outro.value + " sec";
    elements.renderHint.textContent = elements.narration.src ? "Narration and selected visuals will be mixed in the browser." : "Add narration audio for a spoken video; a silent visual render is also available.";
    if (elements.outputProfile.value !== "youtube-full" && scenes.length) elements.renderHint.textContent += " Segment timing is estimated from script length.";
    updateCaptionPanel();
    refreshChapterDescription();
    drawAt(renderRange.start);
  }

  function activeScene(time) {
    for (var i = 0; i < scenes.length; i++) if (time < scenes[i].end || i === scenes.length - 1) return scenes[i];
    return scenes[scenes.length - 1] || { heading: elements.title.value || "The Da Vinci Scriptures", text: "", start: 0, end: videoDuration };
  }

  function activeCue(time) {
    for (var i = 0; i < cues.length; i++) if (time >= cues[i].start && time < cues[i].end) return cues[i];
    return cues[cues.length - 1] || { text: "", scene: 0 };
  }

  function formatTime(seconds) {
    var safe = Math.max(0, Math.floor(Number(seconds) || 0));
    var minutes = Math.floor(safe / 60);
    var remainder = safe % 60;
    return String(minutes).padStart(2, "0") + ":" + String(remainder).padStart(2, "0");
  }

  function wrapText(context, text, maxWidth, maxLines) {
    var words = String(text || "").split(/\s+/).filter(Boolean);
    var lines = [];
    var line = "";
    words.forEach(function (word) {
      var test = line ? line + " " + word : word;
      if (line && context.measureText(test).width > maxWidth) { lines.push(line); line = word; }
      else line = test;
    });
    if (line) lines.push(line);
    if (lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      var last = lines[maxLines - 1];
      while (last.length > 4 && context.measureText(last + "…").width > maxWidth) last = last.slice(0, -1);
      lines[maxLines - 1] = last.replace(/\s+$/, "") + "…";
    }
    return lines;
  }

  function drawImageCover(image, width, height) {
    if (!image || !image.complete || !image.naturalWidth) return;
    var scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    var drawWidth = image.naturalWidth * scale;
    var drawHeight = image.naturalHeight * scale;
    ctx.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
  }

  function canvasSize() {
    var short = Number(elements.resolution.value) || 1080;
    var portrait = profiles[elements.outputProfile.value].ratio === "portrait";
    elements.canvas.width = portrait ? short : Math.round(short * 16 / 9);
    elements.canvas.height = portrait ? Math.round(short * 16 / 9) : short;
    elements.canvas.style.aspectRatio = portrait ? "9 / 16" : "16 / 9";
    elements.stage.classList.toggle("vertical", portrait);
    elements.canvas.setAttribute("aria-label", profiles[elements.outputProfile.value].label + " composition preview");
  }

  function drawAt(time, options) {
    options = options || {};
    var width = elements.canvas.width;
    var height = elements.canvas.height;
    var portrait = height > width;
    var sceneTime = options.isOutro && options.range ? Math.max(options.range.start, options.range.end - .01) : Math.min(time, scriptDuration);
    var scene = activeScene(sceneTime);
    var cue = activeCue(sceneTime);
    var sceneIndex = Math.max(0, scenes.indexOf(scene));
    var visual = visualAssets.length ? visualAssets[sceneIndex % visualAssets.length] : coverImage;
    var shortSide = Math.min(width, height);
    var isOutro = (options.isOutro === true || time >= scriptDuration) && Number(elements.outro.value) > 0;
    ctx.clearRect(0, 0, width, height);
    var background = ctx.createLinearGradient(0, 0, width, height);
    background.addColorStop(0, "#142c3b"); background.addColorStop(.54, "#0b1925"); background.addColorStop(1, "#233629");
    ctx.fillStyle = background; ctx.fillRect(0, 0, width, height);
    if (visual && !isOutro) drawImageCover(visual, width, height);
    var veil = ctx.createLinearGradient(0, 0, 0, height);
    veil.addColorStop(0, "rgba(5,12,18,.48)"); veil.addColorStop(.42, "rgba(5,12,18,.24)"); veil.addColorStop(1, "rgba(5,12,18,.91)");
    ctx.fillStyle = veil; ctx.fillRect(0, 0, width, height);
    ctx.strokeStyle = "rgba(233,197,130,.68)"; ctx.lineWidth = Math.max(2, shortSide * .003);
    ctx.strokeRect(shortSide * .055, shortSide * .055, width - shortSide * .11, height - shortSide * .11);
    var margin = shortSide * (portrait ? .12 : .10);
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#f0c977"; ctx.font = "700 " + Math.round(shortSide * .027) + "px Arial, sans-serif";
    ctx.fillText("THE DA VINCI SCRIPTURES", margin, margin + shortSide * .025);
    ctx.fillStyle = "rgba(244,238,225,.74)"; ctx.font = "600 " + Math.round(shortSide * .017) + "px Arial, sans-serif";
    ctx.textAlign = "right"; ctx.fillText(selectedSermonNumber ? "SERMON " + selectedSermonNumber : "BROADCAST STUDIO", width - margin, margin + shortSide * .022);
    var headline = isOutro ? "Continue the conversation." : (scene.heading === "Introduction" ? (elements.title.value || "A deeper way to read") : scene.heading);
    var titleFont = Math.round(shortSide * (portrait ? .078 : .068));
    ctx.textAlign = "left"; ctx.fillStyle = "#fff8e9"; ctx.font = "600 " + titleFont + "px Georgia, serif";
    ctx.shadowColor = "rgba(0,0,0,.42)"; ctx.shadowBlur = shortSide * .018;
    var titleLines = wrapText(ctx, headline, width - margin * 2, portrait ? 4 : 3);
    var titleY = isOutro ? height * .48 : (portrait ? height * .37 : height * .40);
    titleLines.forEach(function (line, index) { ctx.fillText(line, margin, titleY + index * titleFont * 1.12); });
    ctx.shadowBlur = 0;
    if (isOutro) {
      ctx.fillStyle = "#e4c27f"; ctx.font = "600 " + Math.round(shortSide * .027) + "px Arial, sans-serif";
      ctx.fillText(elements.title.value || "Read the full sermon in the library", margin, titleY + titleLines.length * titleFont * 1.35);
    } else if (elements.captionsEnabled.checked && cue.text) {
      var captionFont = Math.round(shortSide * (portrait ? .043 : .038));
      ctx.font = "600 " + captionFont + "px Arial, sans-serif";
      var captionLines = wrapText(ctx, cue.text, width - margin * 2.4, 3);
      var lineHeight = captionFont * 1.35;
      var boxHeight = captionLines.length * lineHeight + shortSide * .055;
      var boxY = height - margin * .84 - boxHeight;
      ctx.fillStyle = "rgba(3,10,16,.76)";
      ctx.fillRect(margin * .72, boxY, width - margin * 1.44, boxHeight);
      ctx.fillStyle = "#fffdf7"; ctx.font = "600 " + captionFont + "px Arial, sans-serif";
      captionLines.forEach(function (line, index) { ctx.fillText(line, margin, boxY + shortSide * .042 + (index + 1) * lineHeight); });
    }
    ctx.fillStyle = "rgba(240,201,119,.86)";
    var shownTime = Number.isFinite(options.relativeTime) ? options.relativeTime : (renderRange.index >= 0 ? Math.max(0, time - renderRange.start) : time);
    var shownDuration = Number.isFinite(options.duration) ? options.duration : (renderRange.index >= 0 ? renderDuration : videoDuration);
    ctx.fillRect(margin, height - margin * .42, (width - margin * 2) * Math.min(1, Math.max(0, shownTime / Math.max(1, shownDuration))), Math.max(3, shortSide * .004));
    var displayScene = isOutro ? "OUTRO" : scene.heading;
    elements.sceneReadout.textContent = displayScene + " · " + Math.max(0, sceneIndex + 1) + " / " + Math.max(1, scenes.length);
    elements.timeReadout.textContent = formatTime(shownTime) + " / " + formatTime(shownDuration);
  }

  function drawLoop() {
    if (!previewRunning && !recorder) return;
    if (recorder) {
      var renderElapsed = Math.max(0, (performance.now() - renderStartedAt) / 1000);
      var renderContentElapsed = Math.min(renderElapsed, renderContentDuration);
      var renderTime = renderRange.start + renderContentElapsed;
      if (renderElapsed >= renderContentDuration && elements.narration.src && !elements.narration.paused) {
        previewOutro = true;
        elements.narration.pause();
      }
      drawAt(renderTime, { isOutro: renderElapsed >= renderContentDuration, relativeTime: Math.min(renderElapsed, renderDuration), duration: renderDuration, range: renderRange });
      if (renderElapsed >= renderDuration) { stopRender(); return; }
    } else {
      var previewElapsed = Math.max(0, (performance.now() - previewStart) / 1000);
      var previewContentElapsed = Math.min(previewElapsed, previewContentDuration);
      var previewTime = previewRange.start + previewContentElapsed;
      if (previewElapsed >= previewContentDuration && elements.narration.src && !elements.narration.paused) {
        previewOutro = true;
        elements.narration.pause();
      }
      drawAt(previewTime, { isOutro: previewElapsed >= previewContentDuration, relativeTime: Math.min(previewElapsed, previewDuration), duration: previewDuration, range: previewRange });
      if (previewRunning && previewElapsed >= previewDuration) { stopPreview(); return; }
    }
    previewFrame = requestAnimationFrame(drawLoop);
  }

  function updateScript() {
    rebuildTimeline();
    showMetadata();
    setStatus("Unsaved edits", "saving");
    window.clearTimeout(updateScript.saveTimer);
    updateScript.saveTimer = window.setTimeout(saveProject, 450);
  }

  function updateCaptionPanel() {
    var visible = cues.filter(function (cue) { return cue.end > renderRange.start && cue.start < renderRange.end; });
    var top = visible.slice(0, 4).map(function (cue) {
      return '<div><span>' + formatTime(Math.max(0, cue.start - renderRange.start)) + '</span>' + escapeHtml(cue.text) + '</div>';
    }).join("");
    elements.captionPreview.innerHTML = top || "Select a script to create a caption timeline.";
    elements.captionNote.textContent = elements.narration.src
      ? "Draft cues are timed across the narration using script length. Review the SRT against the finished voice track."
      : "Without narration audio, cue timing is a visual draft. Review the SRT before publishing.";
  }

  function updateDestinations() {
    var active = elements.destinations.filter(function (input) { return input.checked; });
    var ratios = {};
    active.forEach(function (input) { ratios[profiles[input.dataset.destination].ratio] = true; });
    var count = Object.keys(ratios).length;
    elements.destinationSummary.textContent = active.length + " destinations selected · " + count + " video format" + (count === 1 ? "" : "s");
    saveProject();
  }

  function loadNarration(file) {
    if (narrationUrl) URL.revokeObjectURL(narrationUrl);
    narrationUrl = file ? URL.createObjectURL(file) : "";
    elements.narration.pause();
    elements.narration.removeAttribute("src");
    if (file) {
      elements.narration.src = narrationUrl;
      elements.narrationName.textContent = file.name;
      elements.narration.load();
      elements.downloadNarration.hidden = true;
    } else {
      elements.narrationName.textContent = "Choose WAV, MP3, M4A, or another browser audio file";
      elements.downloadNarration.hidden = true;
    }
    rebuildTimeline();
    saveProject();
  }

  function syncNarrationTitle(previousTitle) {
    var title = elements.title.value.trim();
    if (!title) return false;
    var source = String(elements.script.value || "").replace(/\r\n?/g, "\n");
    var lines = source.split("\n");
    var firstIndex = lines.findIndex(function (line) { return line.trim(); });
    if (firstIndex >= 0 && normalize(lines[firstIndex].trim()) === normalize(title)) return false;
    if (firstIndex >= 0 && previousTitle && normalize(lines[firstIndex].trim()) === normalize(previousTitle.trim())) {
      lines[firstIndex] = title;
      elements.script.value = lines.join("\n");
    } else {
      elements.script.value = title + (source.trim() ? "\n\n" + source.trim() : "");
    }
    return true;
  }

  function narrationText() {
    var source = String(elements.script.value || "").replace(/\r\n?/g, "\n").split("\n");
    var title = normalize(elements.title.value.trim());
    var firstContentLine = true;
    var output = [];
    source.forEach(function (rawLine) {
      var line = rawLine.trim();
      if (!line) {
        if (output.length && output[output.length - 1] !== "") output.push("");
        return;
      }
      var isTitle = firstContentLine && title && normalize(line) === title;
      firstContentLine = false;
      if (line.charAt(0) !== "#" && (isTitle || !isHeading(line))) output.push(line);
    });
    return output.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  }

  function setTtsBusy(busy) {
    ttsBusy = busy;
    elements.generateTts.disabled = busy;
    elements.cancelTts.hidden = !busy;
    elements.ttsProgress.hidden = !busy;
    elements.ttsVoice.disabled = busy;
    elements.ttsSpeed.disabled = busy;
    elements.ttsGain.disabled = busy;
  }

  function generateKokoroNarration() {
    if (ttsBusy) return;
    if (syncNarrationTitle()) updateScript();
    var text = narrationText();
    if (!text.trim()) {
      elements.ttsStatus.textContent = "Add narration text before generating speech.";
      elements.script.focus();
      return;
    }
    if (!window.Worker) {
      elements.ttsStatus.textContent = "This browser does not support the Kokoro background worker.";
      return;
    }
    try {
      if (!ttsWorker) {
        ttsWorker = new Worker("/kokoro-q4.worker.js", { type: "module" });
        ttsWorker.addEventListener("message", handleTtsMessage);
        ttsWorker.addEventListener("error", function (event) {
          if (!ttsBusy) return;
          elements.ttsStatus.textContent = event.message || "The Kokoro worker stopped unexpectedly.";
          ttsWorker = null;
          setTtsBusy(false);
        });
      }
      ttsRequestId += 1;
      setTtsBusy(true);
      elements.ttsProgress.value = 0;
      elements.ttsStatus.textContent = "Starting Kokoro Q4 in this browser…";
      saveProject();
      ttsWorker.postMessage({ type: "generate", requestId: ttsRequestId, text: text, voice: elements.ttsVoice.value, speed: Number(elements.ttsSpeed.value), gain: Number(elements.ttsGain.value) });
    } catch (error) {
      elements.ttsStatus.textContent = "Could not start Kokoro Q4: " + String(error.message || error);
      setTtsBusy(false);
    }
  }

  function handleTtsMessage(event) {
    var message = event.data || {};
    if (message.requestId !== ttsRequestId) return;
    if (message.type === "progress") {
      elements.ttsProgress.value = Math.max(0, Math.min(99, Number(message.percent) || 0));
      elements.ttsStatus.textContent = message.message || "Generating narration…";
      return;
    }
    if (message.type === "complete") {
      var blob = new Blob([message.wav], { type: "audio/wav" });
      if (narrationUrl) URL.revokeObjectURL(narrationUrl);
      elements.narration.pause();
      elements.narration.removeAttribute("src");
      narrationUrl = URL.createObjectURL(blob);
      elements.narration.src = narrationUrl;
      elements.narration.load();
      elements.narrationFile.value = "";
      var voiceLabel = elements.ttsVoice.selectedOptions[0] ? elements.ttsVoice.selectedOptions[0].textContent : elements.ttsVoice.value;
      var label = "Kokoro Q4 · " + voiceLabel + " · " + Math.round(Number(elements.ttsSpeed.value) * 100) + "%";
      var filename = "da-vinci-scriptures" + (selectedSermonNumber ? "-" + selectedSermonNumber : "") + "-" + slug(elements.title.value) + "-kokoro-q4-" + elements.ttsVoice.value + ".wav";
      elements.narrationName.textContent = label;
      elements.downloadNarration.href = narrationUrl;
      elements.downloadNarration.download = filename;
      elements.downloadNarration.hidden = false;
      elements.ttsProgress.value = 100;
      elements.ttsStatus.textContent = "Narration ready · " + message.chunks + " spoken section" + (message.chunks === 1 ? "" : "s") + ". Preview it below or render the video.";
      setTtsBusy(false);
      rebuildTimeline();
      saveProject();
      return;
    }
    if (message.type === "cancelled") {
      elements.ttsStatus.textContent = "Speech generation cancelled. Your settings are saved.";
      setTtsBusy(false);
      return;
    }
    if (message.type === "error") {
      elements.ttsStatus.textContent = "Kokoro Q4: " + message.message;
      setTtsBusy(false);
    }
  }

  function cancelKokoroNarration() {
    if (!ttsBusy || !ttsWorker) return;
    elements.ttsStatus.textContent = "Cancelling after the current model operation…";
    ttsWorker.postMessage({ type: "cancel", requestId: ttsRequestId });
  }

  function loadMusic(file) {
    if (musicUrl) URL.revokeObjectURL(musicUrl);
    musicUrl = file ? URL.createObjectURL(file) : "";
    selectedMusicTrack = "";
    musicSelectionMode = file ? "local" : "recommendation";
    elements.musicLibrary.value = "";
    elements.music.pause(); elements.music.removeAttribute("src");
    if (file) {
      elements.music.src = musicUrl; elements.musicName.textContent = file.name; elements.music.load();
    } else {
      elements.musicName.textContent = "Choose a sermon to load its recommended track";
    }
    saveProject();
  }

  function loadRecommendedMusic(track, mode) {
    if (musicUrl) { URL.revokeObjectURL(musicUrl); musicUrl = ""; }
    selectedMusicTrack = String(track || "");
    musicSelectionMode = mode || "recommendation";
    elements.music.pause();
    elements.music.removeAttribute("src");
    elements.musicLibrary.value = "";
    if (selectedMusicTrack) {
      elements.music.src = "/api/music/music-20261207/tracks/" + encodeURIComponent(selectedMusicTrack);
      elements.musicLibrary.value = selectedMusicTrack;
      elements.musicName.textContent = "Recommended: " + selectedMusicTrack;
      elements.music.load();
    } else {
      elements.musicName.textContent = selectedSermonNumber ? "Finding this sermon’s recommended track…" : "Choose a sermon to load its recommended track";
    }
    saveProject();
  }

  function applyRecommendedMusicForSermon() {
    if (musicSelectionMode === "local") return;
    if (musicSelectionMode === "library" && selectedMusicTrack) {
      if (!elements.music.getAttribute("src")) loadRecommendedMusic(selectedMusicTrack, "library");
      return;
    }
    if (!selectedSermonNumber) return;
    var track = musicRecommendations[selectedSermonNumber];
    if (!track) {
      if (!selectedMusicTrack) elements.musicName.textContent = "No recommendation available for this sermon";
      return;
    }
    if (selectedMusicTrack === track && elements.music.getAttribute("src")) return;
    loadRecommendedMusic(track, "recommendation");
  }

  function populateMusicLibrary(tracks) {
    musicTracks = Array.isArray(tracks) ? tracks : [];
    elements.musicLibrary.innerHTML = '<option value="">Use sermon recommendation</option>' + musicTracks.map(function (track) {
      return '<option value="' + escapeHtml(track) + '">' + escapeHtml(track.replace(/\.mp3$/i, "")) + '</option>';
    }).join("");
    if (musicSelectionMode === "library" && selectedMusicTrack) elements.musicLibrary.value = selectedMusicTrack;
  }

  function loadVisuals(files) {
    visualUrls.forEach(function (url) { URL.revokeObjectURL(url); });
    visualUrls = []; visualAssets = [];
    Array.prototype.forEach.call(files || [], function (file) {
      if (!file.type || !file.type.startsWith("image/")) return;
      var url = URL.createObjectURL(file);
      var image = new Image();
      image.onload = function () { drawAt(0); };
      image.src = url;
      visualUrls.push(url); visualAssets.push(image);
    });
    elements.visualName.textContent = visualAssets.length ? visualAssets.length + " visual" + (visualAssets.length === 1 ? " selected" : "s selected") + " · assigned in sequence" : "Add photos or illustrations for the video";
    drawAt(0);
  }

  function setProfile() {
    var isFeature = elements.outputProfile.value === "youtube-full";
    elements.scope.value = isFeature ? "full" : "section";
    elements.scope.disabled = true;
    elements.section.disabled = isFeature || !scenes.length;
    elements.renderButton.textContent = isFeature ? "Render full feature" : "Render selected segment";
    updateRenderRanges();
    canvasSize();
    drawAt(renderRange.start);
    updateProgressHint();
  }

  function updateProgressHint() {
    var profile = profiles[elements.outputProfile.value];
    var mime = preferredMimeType();
    var type = mime && mime.indexOf("mp4") !== -1 ? "MP4" : "WebM";
    elements.exportNote.textContent = profile.label + " · " + (profile.ratio === "portrait" ? "9:16 vertical" : "16:9 landscape") + " · " + elements.resolution.value + "p · browser export: " + type + ". Files are rendered locally; upload them through each platform’s own app or website.";
  }

  function preferredMimeType() {
    if (!window.MediaRecorder || !MediaRecorder.isTypeSupported) return "";
    var candidates = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
    for (var i = 0; i < candidates.length; i++) if (MediaRecorder.isTypeSupported(candidates[i])) return candidates[i];
    return "";
  }

  function ensureAudioGraph() {
    var AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) return null;
    if (!audioContext) {
      audioContext = new AudioContextType();
      audioDestination = audioContext.createMediaStreamDestination();
    }
    if (elements.narration.src && !narrationSource) {
      narrationSource = audioContext.createMediaElementSource(elements.narration);
      narrationGain = audioContext.createGain();
      narrationSource.connect(narrationGain);
      narrationGain.connect(audioDestination);
      narrationGain.connect(audioContext.destination);
    }
    if (elements.music.src && !musicSource) {
      musicSource = audioContext.createMediaElementSource(elements.music);
      musicGain = audioContext.createGain();
      musicSource.connect(musicGain);
      musicGain.connect(audioDestination);
      musicGain.connect(audioContext.destination);
    }
    if (musicGain) musicGain.gain.value = Number(elements.musicVolume.value) / 100;
    return audioDestination;
  }

  function activeTime() {
    if (elements.narration.src && !elements.narration.paused) return elements.narration.currentTime;
    if (previewRunning || recorder) return previewOffset + (performance.now() - previewStart) / 1000;
    return previewOffset;
  }

  function playPreview() {
    if (recorder) return;
    if (previewRunning) { stopPreview(); return; }
    if (elements.narration.src || elements.music.src) ensureAudioGraph();
    if (audioContext && audioContext.resume) audioContext.resume();
    previewRunning = true;
    previewOutro = false;
    previewOffset = previewRange.start;
    previewStart = performance.now();
    elements.previewPlay.textContent = "Ⅱ Pause preview";
    elements.previewState.textContent = "PREVIEW";
    if (elements.narration.src) {
      elements.narration.currentTime = previewRange.start;
      elements.narration.play().catch(function () { drawLoop(); });
    }
    if (elements.music.src) { elements.music.currentTime = 0; elements.music.play().catch(function () {}); }
    cancelAnimationFrame(previewFrame);
    previewFrame = requestAnimationFrame(drawLoop);
  }

  function stopPreview() {
    previewRunning = false;
    previewOutro = false;
    cancelAnimationFrame(previewFrame);
    elements.narration.pause(); elements.music.pause();
    previewOffset = previewRange.start;
    elements.previewPlay.textContent = "▶ Preview";
    elements.previewState.textContent = "READY";
    drawAt(previewOffset);
  }

  function timeToSrt(seconds) {
    var ms = Math.max(0, Math.round(seconds * 1000));
    var hours = Math.floor(ms / 3600000); ms %= 3600000;
    var minutes = Math.floor(ms / 60000); ms %= 60000;
    var secs = Math.floor(ms / 1000); ms %= 1000;
    function pad(value, size) { return String(value).padStart(size, "0"); }
    return pad(hours, 2) + ":" + pad(minutes, 2) + ":" + pad(secs, 2) + "," + pad(ms, 3);
  }

  function makeSrt() {
    var selected = cues.filter(function (cue) { return cue.end > renderRange.start && cue.start < renderRange.end; });
    return selected.map(function (cue, index) {
      var start = Math.max(0, cue.start - renderRange.start);
      var end = Math.min(renderRange.end, cue.end) - renderRange.start;
      end = Math.max(start + .2, end);
      return (index + 1) + "\n" + timeToSrt(start) + " --> " + timeToSrt(end) + "\n" + cue.text;
    }).join("\n\n") + "\n";
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url; link.download = filename;
    document.body.appendChild(link); link.click(); link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function slug(text) { return normalize(text).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 70) || "scripture-video"; }

  function makeMetadataText() {
    saveVisibleMetadata();
    var meta = currentMetadata();
    var lines = [meta.title || elements.title.value, "", meta.description || ""];
    if (meta.hashtags && meta.hashtags.trim()) lines.push("", meta.hashtags.trim());
    return lines.join("\n").trim() + "\n";
  }

  function platformInfo() {
    saveVisibleMetadata();
    var key = elements.metadataProfile.value;
    var profile = profiles[key];
    var meta = currentMetadata();
    var segmentIndex = selectedMetadataSegmentIndex();
    var segment = key === "youtube-full" ? null : scenes[segmentIndex];
    return {
      platform: profile.label,
      title: meta.title || elements.title.value,
      description: meta.description || "",
      hashtags: meta.hashtags || "",
      tags: String(meta.hashtags || "").split(/[\s,]+/).filter(Boolean),
      videoAspectRatio: profile.ratio === "portrait" ? "9:16" : "16:9",
      cut: segment ? "Segment: " + segment.heading : "Full length feature",
      segmentNumber: segment ? segmentIndex + 1 : null,
      segmentHeading: segment ? segment.heading : null,
      durationSeconds: Math.round((segment ? segment.duration : scriptDuration) + Number(elements.outro.value || 0)),
      sermonNumber: selectedSermonNumber || null
    };
  }

  function downloadAllSegmentMetadata() {
    var profileKey = elements.metadataProfile.value;
    if (profileKey === "youtube-full") {
      elements.segmentMetadataNote.textContent = "Choose a short-form platform to download per-segment details.";
      return;
    }
    saveVisibleMetadata();
    var profile = profiles[profileKey];
    var segments = scenes.map(function (scene, index) {
      var meta = metadataFor(profileKey, index);
      return {
        segmentNumber: index + 1,
        heading: scene.heading,
        title: meta.title || elements.title.value,
        description: meta.description || "",
        tags: String(meta.hashtags || "").split(/[\s,]+/).filter(Boolean),
        hashtags: meta.hashtags || "",
        durationSeconds: Math.round(scene.duration + Number(elements.outro.value || 0)),
        videoAspectRatio: profile.ratio === "portrait" ? "9:16" : "16:9"
      };
    });
    var info = { platform: profile.label, featureTitle: elements.title.value, sermonNumber: selectedSermonNumber || null, segments: segments };
    saveProject();
    downloadBlob(new Blob([JSON.stringify(info, null, 2)], { type: "application/json;charset=utf-8" }), "da-vinci-scriptures-" + slug(profile.label) + "-segments.json");
  }

  function stopRender() {
    if (renderTimer) window.clearTimeout(renderTimer);
    if (renderInterval) window.clearInterval(renderInterval);
    renderTimer = 0; renderInterval = 0;
    elements.narration.pause(); elements.music.pause();
    if (recorder && recorder.state !== "inactive") recorder.stop();
  }

  function renderVideo() {
    if (!window.MediaRecorder || !elements.canvas.captureStream) {
      elements.renderHint.textContent = "This browser does not support local video rendering.";
      return;
    }
    if (recorder) return;
    if (!scenes.length || !elements.script.value.trim()) {
      elements.renderHint.textContent = "Choose a sermon or enter a script before rendering.";
      elements.script.focus();
      return;
    }
    if (priorDownloadUrl) { URL.revokeObjectURL(priorDownloadUrl); priorDownloadUrl = ""; }
    elements.downloadVideo.hidden = true;
    elements.renderStatus.hidden = false;
    elements.renderButton.disabled = true;
    elements.stopButton.hidden = false;
    elements.outputProfile.disabled = true;
    elements.resolution.disabled = true;
    elements.previewState.textContent = "RENDERING";
    elements.previewState.parentElement.classList.add("busy");
    elements.renderLabel.textContent = "Preparing local composition…";
    elements.renderBar.value = 0;
    var mime = preferredMimeType();
    var stream = elements.canvas.captureStream(30);
    var destination = ensureAudioGraph();
    if (destination) {
      destination.stream.getAudioTracks().forEach(function (track) { stream.addTrack(track); });
    }
    try {
      recorder = new MediaRecorder(stream, Object.assign({ videoBitsPerSecond: Number(elements.resolution.value) >= 1080 ? 8000000 : 5000000 }, mime ? { mimeType: mime } : {}));
    } catch (error) {
      recorder = null;
      stream.getTracks().forEach(function (track) { track.stop(); });
      elements.renderHint.textContent = "The browser could not start a local video recording.";
      resetRenderControls();
      return;
    }
    recorderChunks = [];
    recorder.ondataavailable = function (event) { if (event.data && event.data.size) recorderChunks.push(event.data); };
    recorder.onerror = function () {
      elements.renderHint.textContent = "The local recording stopped because the browser reported an error.";
      stopRender();
    };
    recorder.onstop = function () {
      cancelAnimationFrame(previewFrame);
      var actualMime = recorder && recorder.mimeType ? recorder.mimeType : (mime || "video/webm");
      var extension = actualMime.indexOf("mp4") !== -1 ? "mp4" : "webm";
      var blob = new Blob(recorderChunks, { type: actualMime });
      var profile = profiles[elements.outputProfile.value];
      var number = selectedSermonNumber ? "-" + selectedSermonNumber : "";
      var clipName = renderRange.index >= 0 ? "-segment-" + String(renderRange.index + 1).padStart(2, "0") + "-" + slug(scenes[renderRange.index].heading) : "";
      var name = "da-vinci-scriptures" + number + "-" + slug(elements.title.value) + clipName + "-" + profile.filename + "-" + elements.resolution.value + "p." + extension;
      priorDownloadUrl = URL.createObjectURL(blob);
      elements.downloadVideo.href = priorDownloadUrl;
      elements.downloadVideo.download = name;
      elements.downloadVideo.hidden = false;
      elements.renderLabel.textContent = "Render ready · " + (blob.size / 1048576).toFixed(1) + " MB · " + extension.toUpperCase();
      elements.renderTime.textContent = name;
      elements.renderHint.textContent = "Video is ready on this device. Use the selected output profile when uploading.";
      stream.getTracks().forEach(function (track) { track.stop(); });
      recorder = null;
      resetRenderControls();
      drawAt(renderRange.start);
    };
    try {
      if (audioContext && audioContext.resume) audioContext.resume();
      recorder.start(1000);
      renderStartedAt = performance.now(); previewStart = renderStartedAt; previewOffset = renderRange.start;
      elements.renderLabel.textContent = "Recording the composition in this browser…";
      if (elements.narration.src) { elements.narration.currentTime = renderRange.start; elements.narration.play().catch(function () {}); }
      if (elements.music.src) { elements.music.currentTime = 0; elements.music.play().catch(function () {}); }
      previewRunning = false;
      cancelAnimationFrame(previewFrame);
      previewFrame = requestAnimationFrame(drawLoop);
      var totalMs = Math.max(1000, renderDuration * 1000);
      renderTimer = window.setTimeout(stopRender, totalMs + 350);
      renderInterval = window.setInterval(function () {
        var elapsed = Math.min(renderDuration, (performance.now() - renderStartedAt) / 1000);
        var pct = Math.min(99, Math.floor(elapsed / Math.max(1, renderDuration) * 100));
        elements.renderBar.value = pct;
        elements.renderTime.textContent = formatTime(elapsed) + " / " + formatTime(renderDuration);
      }, 250);
    } catch (error) {
      elements.renderHint.textContent = "The browser could not start recording. Try another output format or lower the resolution.";
      stopRender();
      recorder = null;
      cancelAnimationFrame(previewFrame);
      resetRenderControls();
    }
  }

  function resetRenderControls() {
    if (renderTimer) window.clearTimeout(renderTimer);
    if (renderInterval) window.clearInterval(renderInterval);
    renderTimer = 0; renderInterval = 0;
    elements.renderButton.disabled = false;
    elements.stopButton.hidden = true;
    elements.outputProfile.disabled = false;
    elements.resolution.disabled = false;
    elements.previewState.textContent = "READY";
    elements.previewState.parentElement.classList.remove("busy");
    elements.renderBar.value = 100;
  }

  function initializeDestinationState() {
    var selected = Array.isArray(cachedProject.destinations) ? cachedProject.destinations : profileKeys;
    elements.destinations.forEach(function (input) { input.checked = selected.indexOf(input.dataset.destination) !== -1; });
    updateDestinations();
  }

  function initializeProject() {
    cachedProject = restoreProject();
    selectedSermonNumber = cachedProject.selectedSermonNumber || "";
    elements.title.value = cachedProject.title || "";
    elements.script.value = cachedProject.script || "";
    if (syncNarrationTitle(cachedProject.title || "")) cachedProject.script = elements.script.value;
    elements.outputProfile.value = profiles[cachedProject.outputProfile] ? cachedProject.outputProfile : "youtube-full";
    elements.resolution.value = cachedProject.resolution === "720" ? "720" : "1080";
    elements.scope.value = cachedProject.scope === "section" ? "section" : "full";
    pendingSectionIndex = Math.max(0, Number(cachedProject.section) || 0);
    elements.postSegment.value = String(Math.max(0, Number(cachedProject.metadataSegment) || 0));
    elements.metadataProfile.value = profiles[cachedProject.metadataProfile] ? cachedProject.metadataProfile : "youtube-full";
    metadataByProfile = cachedProject.metadataByProfile || {};
    selectedMusicTrack = cachedProject.musicTrack || "";
    musicSelectionMode = cachedProject.musicMode === "library" ? "library" : "recommendation";
    elements.captionsEnabled.checked = cachedProject.captions !== false;
    elements.outro.value = String(cachedProject.outro == null ? 10 : Math.max(0, Math.min(20, Number(cachedProject.outro))));
    elements.musicVolume.value = String(cachedProject.musicVolume == null ? 18 : Math.max(0, Math.min(50, Number(cachedProject.musicVolume))));
    elements.ttsVoice.value = kokoroVoices.has(cachedProject.ttsVoice) ? cachedProject.ttsVoice : "af_heart";
    elements.ttsSpeed.value = String(Math.max(.6, Math.min(1.4, Number(cachedProject.ttsSpeed) || 1.2)));
    elements.ttsGain.value = String(Math.max(60, Math.min(140, Number(cachedProject.ttsGain) || 100)));
    elements.ttsSpeedValue.value = Math.round(Number(elements.ttsSpeed.value) * 100) + "%";
    elements.ttsSpeedValue.textContent = elements.ttsSpeedValue.value;
    elements.ttsGainValue.value = elements.ttsGain.value + "%";
    elements.ttsGainValue.textContent = elements.ttsGainValue.value;
    elements.ttsStatus.textContent = cachedProject.ttsVoice || cachedProject.ttsSpeed || cachedProject.ttsGain
      ? "Your previous Kokoro Q4 voice settings were restored from this browser."
      : "Settings save in this browser. First use downloads the Kokoro Q4 model weights (about 305 MB).";
    elements.musicVolumeValue.value = elements.musicVolume.value + "%";
    elements.musicVolumeValue.textContent = elements.musicVolume.value + "%";
    lastMetadataProfile = elements.metadataProfile.value;
    showMetadata();
    initializeDestinationState();
    canvasSize();
    rebuildTimeline();
    setProfile();
    showMetadata();
    saveProject();
  }

  function bindEvents() {
    elements.sermonSearch.addEventListener("input", renderSermonPicks);
    $("#clear-sermon-search").addEventListener("click", function () { elements.sermonSearch.value = ""; renderSermonPicks(); elements.sermonSearch.focus(); });
    elements.sermonPicks.addEventListener("click", function (event) {
      var button = event.target.closest("[data-sermon]");
      if (!button) return;
      var sermon = records.find(function (item) { return item.number === button.dataset.sermon; });
      if (sermon) setSelectedSermon(sermon);
    });
    elements.title.addEventListener("input", function () {
      var old = cachedProject.title || "";
      var oldFullTitle = fullVideoTitle(old);
      profileKeys.forEach(function (key) {
        var profileMeta = metadataByProfile[key];
        if (!profileMeta) return;
        if (key === "youtube-full" && profileMeta.title === oldFullTitle) profileMeta.title = fullVideoTitle(elements.title.value);
        else if (!profileMeta.title || profileMeta.title === old) profileMeta.title = elements.title.value;
        Object.keys(profileMeta.segments || {}).forEach(function (segmentKey) {
          var segmentMeta = profileMeta.segments[segmentKey];
          if (old && segmentMeta.title && segmentMeta.title.indexOf(old + " — ") === 0) segmentMeta.title = elements.title.value + segmentMeta.title.slice(old.length);
        });
      });
      if (elements.postTitle.value === oldFullTitle || elements.postTitle.value === old || !elements.postTitle.value) {
        elements.postTitle.value = elements.metadataProfile.value === "youtube-full" ? fullVideoTitle(elements.title.value) : elements.title.value;
      }
      syncNarrationTitle(old);
      cachedProject.title = elements.title.value;
      updateScript(); saveVisibleMetadata(); showMetadata();
    });
    elements.script.addEventListener("input", updateScript);
    $("#clear-script").addEventListener("click", function () { elements.script.value = ""; updateScript(); });
    elements.destinations.forEach(function (input) { input.addEventListener("change", updateDestinations); });
    elements.narrationFile.addEventListener("change", function () { loadNarration(elements.narrationFile.files[0]); });
    elements.generateTts.addEventListener("click", generateKokoroNarration);
    elements.cancelTts.addEventListener("click", cancelKokoroNarration);
    elements.ttsVoice.addEventListener("change", saveProject);
    elements.ttsSpeed.addEventListener("input", function () {
      elements.ttsSpeedValue.value = Math.round(Number(elements.ttsSpeed.value) * 100) + "%";
      elements.ttsSpeedValue.textContent = elements.ttsSpeedValue.value;
      rebuildTimeline();
      saveProject();
    });
    elements.ttsGain.addEventListener("input", function () {
      elements.ttsGainValue.value = elements.ttsGain.value + "%";
      elements.ttsGainValue.textContent = elements.ttsGainValue.value;
      saveProject();
    });
    elements.visualFiles.addEventListener("change", function () { loadVisuals(elements.visualFiles.files); });
    elements.musicFile.addEventListener("change", function () { loadMusic(elements.musicFile.files[0]); });
    elements.musicLibrary.addEventListener("change", function () {
      if (elements.musicLibrary.value) loadRecommendedMusic(elements.musicLibrary.value, "library");
      else { loadRecommendedMusic("", "recommendation"); applyRecommendedMusicForSermon(); }
    });
    elements.narration.addEventListener("loadedmetadata", rebuildTimeline);
    elements.musicVolume.addEventListener("input", function () {
      elements.musicVolumeValue.value = elements.musicVolume.value + "%";
      elements.musicVolumeValue.textContent = elements.musicVolume.value + "%";
      if (musicGain) musicGain.gain.value = Number(elements.musicVolume.value) / 100;
      saveProject();
    });
    elements.metadataProfile.addEventListener("change", function () { saveVisibleMetadata(lastMetadataProfile, lastMetadataSegmentIndex); showMetadata(); saveProject(); });
    elements.postTitle.addEventListener("blur", function () {
      if (elements.metadataProfile.value !== "youtube-full") return;
      saveVisibleMetadata(); showMetadata(); saveProject();
    });
    [elements.postTitle, elements.postDescription, elements.postHashtags].forEach(function (field) { field.addEventListener("input", function () {
      if (field === elements.postDescription && elements.metadataProfile.value === "youtube-full") youtubeChaptersAuto = false;
      saveVisibleMetadata(); saveProject();
    }); });
    elements.outputProfile.addEventListener("change", function () {
      saveVisibleMetadata(undefined, selectedMetadataSegmentIndex());
      setProfile();
      elements.metadataProfile.value = elements.outputProfile.value;
      showMetadata();
      saveProject();
    });
    elements.resolution.addEventListener("change", function () { setProfile(); saveProject(); });
    elements.captionsEnabled.addEventListener("change", function () { drawAt(activeTime()); saveProject(); });
    elements.outro.addEventListener("input", function () { rebuildTimeline(); saveProject(); });
    elements.scope.addEventListener("change", function () { if (previewRunning) stopPreview(); setProfile(); rebuildTimeline(); saveProject(); });
    elements.section.addEventListener("change", function () {
      if (previewRunning) stopPreview();
      if (elements.metadataProfile.value === elements.outputProfile.value && elements.outputProfile.value !== "youtube-full") {
        saveVisibleMetadata(undefined, lastMetadataSegmentIndex);
        elements.postSegment.value = elements.section.value;
        showMetadata();
      }
      updateRenderRanges(); updateCaptionPanel(); drawAt(renderRange.start); saveProject();
    });
    elements.postSegment.addEventListener("change", function () {
      saveVisibleMetadata(undefined, lastMetadataSegmentIndex);
      if (elements.outputProfile.value === elements.metadataProfile.value && elements.outputProfile.value !== "youtube-full") elements.section.value = elements.postSegment.value;
      showMetadata(); updateRenderRanges(); updateCaptionPanel(); drawAt(renderRange.start); saveProject();
    });
    elements.previewPlay.addEventListener("click", playPreview);
    elements.narration.addEventListener("timeupdate", function () { if (!recorder && !previewRunning) drawAt(elements.narration.currentTime); });
    elements.narration.addEventListener("play", function () { elements.previewState.textContent = "PLAYING"; if (!recorder) { previewRunning = true; previewStart = performance.now(); previewOffset = elements.narration.currentTime; previewFrame = requestAnimationFrame(drawLoop); } });
    elements.narration.addEventListener("pause", function () {
      if (previewOutro || (previewRunning && elements.narration.currentTime >= previewRange.end - .05)) { previewOutro = false; return; }
      if (!recorder) { previewRunning = false; cancelAnimationFrame(previewFrame); drawAt(elements.narration.currentTime || renderRange.start); elements.previewState.textContent = "READY"; }
    });
    elements.music.addEventListener("timeupdate", function () { if (!recorder && !previewRunning) drawAt(activeTime()); });
    elements.renderButton.addEventListener("click", renderVideo);
    elements.stopButton.addEventListener("click", stopRender);
    $("#download-captions").addEventListener("click", function () {
      if (!cues.length) { elements.captionNote.textContent = "Add a script before downloading captions."; return; }
      var stem = slug(elements.title.value);
      var clipName = renderRange.index >= 0 ? "-segment-" + String(renderRange.index + 1).padStart(2, "0") + "-" + slug(scenes[renderRange.index].heading) : "";
      downloadBlob(new Blob([makeSrt()], { type: "text/plain;charset=utf-8" }), "da-vinci-scriptures" + (selectedSermonNumber ? "-" + selectedSermonNumber : "") + "-" + stem + clipName + ".srt");
    });
    $("#copy-metadata").addEventListener("click", function (event) {
      var button = event.currentTarget;
      var text = makeMetadataText();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { button.textContent = "Copied"; window.setTimeout(function () { button.textContent = "Copy post text"; }, 1500); }).catch(function () { button.textContent = "Use Download details"; });
      } else {
        var box = document.createElement("textarea"); box.value = text; document.body.appendChild(box); box.select(); document.execCommand("copy"); box.remove();
        button.textContent = "Copied"; window.setTimeout(function () { button.textContent = "Copy post text"; }, 1500);
      }
    });
    $("#download-metadata").addEventListener("click", function () {
      var info = platformInfo();
      downloadBlob(new Blob([JSON.stringify(info, null, 2)], { type: "application/json;charset=utf-8" }), "da-vinci-scriptures-" + slug(info.platform) + "-details.json");
    });
    elements.downloadSegmentMetadata.addEventListener("click", downloadAllSegmentMetadata);
  }

  coverImage.onload = function () { drawAt(activeTime()); };
  coverImage.src = "/assets/sermon-0001-cover.webp";
  bindEvents();
  initializeProject();
  fetch("/data/sermons.json")
    .then(function (response) { if (!response.ok) throw new Error("The library could not be loaded."); return response.json(); })
    .then(function (data) {
      records = data.map(function (item) {
        item.searchText = normalize([item.number, item.title, item.category, item.subcategory].join(" "));
        return item;
      });
      elements.selectedSermon.textContent = selectedSermonNumber ? "SERMON " + selectedSermonNumber + " · Restored local project" : "Choose a sermon from the library or paste your own script below.";
      var requested = new URL(window.location.href).searchParams.get("sermon");
      var match = records.find(function (item) { return item.number === String(requested || selectedSermonNumber).padStart(4, "0"); });
      if (requested && match) setSelectedSermon(match);
      else if (selectedSermonNumber && match) {
        activeSermonSegments = Array.isArray(match.segments) ? match.segments : [];
        activeSermonVideoTags = Array.isArray(match.videoTags) ? match.videoTags : [];
        elements.selectedSermon.textContent = "SERMON " + match.number + " · " + match.category + (match.version ? " · " + match.version : "");
      }
      if (match) applyRecommendedMusicForSermon();
      if (!requested && !selectedSermonNumber && records.length) {
        elements.sermonSearch.placeholder = "Search 500 sermons by number, title, or topic";
      }
      rebuildTimeline();
      if (!requested && selectedSermonNumber && match) {
        restoreSermonMetadata(match);
        showMetadata();
        saveProject();
      }
    })
    .catch(function () { elements.selectedSermon.textContent = "Sermon library unavailable. Paste a script below to continue."; });
  fetch("/data/music-recommendations.json")
    .then(function (response) { if (!response.ok) throw new Error("Music recommendations could not be loaded."); return response.json(); })
    .then(function (data) { musicRecommendations = data && data.sermons && typeof data.sermons === "object" ? data.sermons : {}; populateMusicLibrary(data && data.tracks); applyRecommendedMusicForSermon(); })
    .catch(function () { if (selectedSermonNumber) elements.musicName.textContent = "Music recommendations could not be loaded"; });
}());
