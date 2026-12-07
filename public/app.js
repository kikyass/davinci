(function () {
  "use strict";

  var searchInput = document.getElementById("search-input");
  var resultsRoot = document.getElementById("sermon-grid");
  var topicRoot = document.getElementById("topic-grid");
  var resultCount = document.getElementById("result-count");
  var loadMore = document.getElementById("load-more");
  var resetFilter = document.getElementById("reset-filter");
  var reader = document.getElementById("reader");
  var readerArticle = document.getElementById("reader-article");
  var allSermons = [];
  var selectedCategory = "";
  var visibleCount = 9;
  var activeSermon = null;

  function normalize(value) {
    return String(value || "").toLocaleLowerCase("en").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function compactText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  function matchesSearch(sermon, terms) {
    return terms.every(function (term) { return sermon.searchText.indexOf(term) !== -1; });
  }

  function currentMatches() {
    var terms = normalize(searchInput.value).trim().split(/\s+/).filter(Boolean);
    return allSermons.filter(function (sermon) {
      return (!selectedCategory || sermon.category === selectedCategory) && matchesSearch(sermon, terms);
    });
  }

  function excerpt(sermon) {
    var lines = String(sermon.text || "").split(/\n+/).map(function (line) { return line.trim(); }).filter(Boolean);
    var first = lines.filter(function (line) {
      return normalize(line) !== normalize(sermon.title) && !(line.length < 100 && line === line.toLocaleUpperCase("en"));
    })[0] || "";
    return compactText(first).slice(0, 190);
  }

  function renderTopics() {
    var counts = {};
    allSermons.forEach(function (sermon) { counts[sermon.category] = (counts[sermon.category] || 0) + 1; });
    var categories = Object.keys(counts);
    var html = '<button class="topic-card' + (!selectedCategory ? " is-active" : "") + '" type="button" data-category=""><span class="topic-card-number">✳</span><span class="topic-card-name">All collections</span><span class="topic-card-count">' + allSermons.length.toLocaleString() + ' TEXTS</span></button>';
    categories.forEach(function (category, index) {
      html += '<button class="topic-card' + (selectedCategory === category ? " is-active" : "") + '" type="button" data-category="' + escapeHtml(category) + '"><span class="topic-card-number">' + String(index + 1).padStart(2, "0") + '</span><span class="topic-card-name">' + escapeHtml(category) + '</span><span class="topic-card-count">' + String(counts[category]).padStart(3, "0") + ' TEXTS</span></button>';
    });
    topicRoot.innerHTML = html;
  }

  function renderResults() {
    var matches = currentMatches();
    var shown = matches.slice(0, visibleCount);
    var terms = searchInput.value.trim();
    var label = matches.length === 1 ? "sermon" : "sermons";
    resultCount.textContent = matches.length.toLocaleString() + " " + label + (selectedCategory ? " in “" + selectedCategory + "”" : "") + (terms ? " matching “" + terms + "”" : "");
    resetFilter.hidden = !selectedCategory && !terms;
    loadMore.hidden = shown.length >= matches.length;

    if (!shown.length) {
      resultsRoot.innerHTML = '<div class="no-results"><strong>No sermons found.</strong><p>Try another phrase or clear the current filters.</p><button type="button" data-reset-search>Show the full collection</button></div>';
      return;
    }

    resultsRoot.innerHTML = shown.map(function (sermon) {
      return '<article class="sermon-card"><button class="sermon-open" type="button" data-sermon="' + escapeHtml(sermon.number) + '" aria-label="Read sermon ' + escapeHtml(sermon.number) + ': ' + escapeHtml(sermon.title) + '"><span class="sermon-topline"><span class="sermon-number">№ ' + escapeHtml(sermon.number) + '</span><span class="sermon-category">' + escapeHtml(sermon.category) + '</span></span><span class="sermon-title">' + escapeHtml(sermon.title) + '</span><span class="sermon-excerpt">' + escapeHtml(excerpt(sermon)) + '</span></button></article>';
    }).join("");
  }

  function textMarkup(sermon) {
    var lines = String(sermon.text || "").split(/\n{2,}/);
    var chunks = [];
    lines.forEach(function (line, index) {
      var value = line.trim();
      if (!value || (index === 0 && normalize(value) === normalize(sermon.title))) return;
      var heading = value.length <= 105 && value === value.toLocaleUpperCase("en") && /[A-Z]/.test(value);
      chunks.push(heading ? "<h2>" + escapeHtml(value) + "</h2>" : "<p>" + escapeHtml(value).replace(/\n/g, "<br>") + "</p>");
    });
    return chunks.join("");
  }

  function updateAddress(number, push) {
    var url = new URL(window.location.href);
    if (number) url.searchParams.set("sermon", number);
    else url.searchParams.delete("sermon");
    if (push) window.history.pushState({ sermon: number || null }, "", url);
    else window.history.replaceState({ sermon: number || null }, "", url);
  }

  function openSermon(number, push) {
    var sermon = allSermons.find(function (item) { return item.number === String(number).padStart(4, "0"); });
    if (!sermon) return;
    activeSermon = sermon;
    document.getElementById("video-from-sermon").href = "/studio.html?sermon=" + encodeURIComponent(sermon.number);
    var words = compactText(sermon.text).split(/\s+/).filter(Boolean).length;
    var minutes = Math.max(1, Math.ceil(words / 220));
    readerArticle.innerHTML = '<p class="reader-kicker">THE DA VINCI SCRIPTURES &nbsp;·&nbsp; № ' + escapeHtml(sermon.number) + '</p><h1 id="reader-title">' + escapeHtml(sermon.title) + '</h1><p class="reader-subcategory">' + escapeHtml(sermon.category) + ' &nbsp; / &nbsp; ' + escapeHtml(sermon.subcategory) + (sermon.version ? ' &nbsp; · &nbsp; ' + escapeHtml(sermon.version) : '') + ' &nbsp; · &nbsp; ' + minutes + ' MIN READ</p><div class="reader-rule"></div><div class="reader-body">' + textMarkup(sermon) + '</div>';
    document.getElementById("previous-sermon").disabled = Number(sermon.number) <= 1;
    document.getElementById("next-sermon").disabled = Number(sermon.number) >= allSermons.length;
    updateAddress(sermon.number, push);
    if (!reader.open) reader.showModal();
    readerArticle.scrollTop = 0;
    document.getElementById("close-reader").focus();
  }

  function closeSermon(updateUrl) {
    if (reader.open) reader.close();
    if (updateUrl !== false) updateAddress("", false);
    activeSermon = null;
  }

  function downloadSermon() {
    if (!activeSermon) return;
    var content = activeSermon.title + "\nThe Da Vinci Scriptures · Sermon " + activeSermon.number + "\n\n" + activeSermon.text + "\n";
    var blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    var anchor = document.createElement("a");
    var slug = normalize(activeSermon.title).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    var objectUrl = URL.createObjectURL(blob);
    anchor.href = objectUrl;
    anchor.download = "sermon-" + activeSermon.number + "-" + slug + ".txt";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
  }

  function resetAll() {
    selectedCategory = "";
    searchInput.value = "";
    visibleCount = 9;
    renderTopics();
    renderResults();
  }

  topicRoot.addEventListener("click", function (event) {
    var button = event.target.closest("[data-category]");
    if (!button) return;
    selectedCategory = button.getAttribute("data-category") || "";
    visibleCount = 9;
    renderTopics();
    renderResults();
    document.getElementById("collection").scrollIntoView({ behavior: "smooth" });
  });

  resultsRoot.addEventListener("click", function (event) {
    var openButton = event.target.closest("[data-sermon]");
    if (openButton) openSermon(openButton.getAttribute("data-sermon"), true);
    if (event.target.closest("[data-reset-search]")) resetAll();
  });

  searchInput.addEventListener("input", function () { visibleCount = 9; renderResults(); });
  loadMore.addEventListener("click", function () { visibleCount += 9; renderResults(); });
  resetFilter.addEventListener("click", resetAll);
  document.getElementById("close-reader").addEventListener("click", function () { closeSermon(); });
  document.getElementById("download-sermon").addEventListener("click", downloadSermon);
  document.getElementById("previous-sermon").addEventListener("click", function () {
    if (activeSermon) openSermon(String(Number(activeSermon.number) - 1), true);
  });
  document.getElementById("next-sermon").addEventListener("click", function () {
    if (activeSermon) openSermon(String(Number(activeSermon.number) + 1), true);
  });
  document.getElementById("copy-link").addEventListener("click", function (event) {
    var button = event.currentTarget;
    if (!activeSermon) return;
    navigator.clipboard.writeText(window.location.href).then(function () {
      button.textContent = "Link copied";
      window.setTimeout(function () { button.textContent = "Copy link"; }, 1600);
    }).catch(function () {
      button.textContent = "Copy the address above";
      window.setTimeout(function () { button.textContent = "Copy link"; }, 2000);
    });
  });
  reader.addEventListener("click", function (event) {
    if (event.target === reader) closeSermon();
  });
  reader.addEventListener("close", function () {
    if (new URL(window.location.href).searchParams.has("sermon")) updateAddress("", false);
  });
  window.addEventListener("popstate", function () {
    var number = new URL(window.location.href).searchParams.get("sermon");
    if (number) openSermon(number, false);
    else closeSermon(false);
  });
  document.addEventListener("keydown", function (event) {
    if ((event.metaKey || event.ctrlKey) && event.key.toLocaleLowerCase() === "k") {
      event.preventDefault();
      searchInput.focus();
      document.getElementById("collection").scrollIntoView({ behavior: "smooth" });
    }
  });

  fetch("/data/sermons.json")
    .then(function (response) {
      if (!response.ok) throw new Error("The library could not be loaded.");
      return response.json();
    })
    .then(function (records) {
      allSermons = records.map(function (sermon) {
        sermon.searchText = normalize([sermon.number, sermon.title, sermon.category, sermon.subcategory, sermon.text].join(" "));
        return sermon;
      });
      renderTopics();
      renderResults();
      var initial = new URL(window.location.href).searchParams.get("sermon");
      if (initial) openSermon(initial, false);
    })
    .catch(function () {
      resultCount.textContent = "The library could not be opened. Please reload the page.";
      topicRoot.innerHTML = '<p class="topic-loading">The collections are temporarily unavailable.</p>';
    });
}());
