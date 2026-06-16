/**
 * BigQuery Release Notes – Frontend logic
 * Fetches notes from the Flask API, renders cards, handles search & tweet modal.
 */

(function () {
  "use strict";

  /* ---- DOM refs ---- */
  const notesList      = document.getElementById("notes-list");
  const skeletonLoader = document.getElementById("skeleton-loader");
  const refreshBtn     = document.getElementById("refresh-btn");
  const searchInput    = document.getElementById("search-input");
  const statusBar      = document.getElementById("status-bar");
  const statusCount    = document.getElementById("status-count");
  const statusUpdated  = document.getElementById("status-updated");
  const errorBanner    = document.getElementById("error-banner");
  const errorText      = document.getElementById("error-text");

  /* Tweet modal refs */
  const tweetModal     = document.getElementById("tweet-modal");
  const tweetTextarea  = document.getElementById("tweet-text");
  const charCount      = document.getElementById("char-count");
  const modalClose     = document.getElementById("modal-close");
  const modalCancel    = document.getElementById("modal-cancel");
  const modalTweet     = document.getElementById("modal-tweet");

  let allEntries = [];

  /* ---- Helpers ---- */

  /** Format an ISO date string to a friendly locale string */
  function formatDate(isoStr) {
    try {
      const d = new Date(isoStr);
      return d.toLocaleDateString("en-US", {
        weekday: "long",
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return isoStr;
    }
  }

  /** Strip HTML to plain text */
  function stripHTML(html) {
    const tmp = document.createElement("div");
    tmp.innerHTML = html;
    return tmp.textContent || tmp.innerText || "";
  }

  /** Classify an h3 heading text to a badge type */
  function badgeClass(text) {
    const t = text.trim().toLowerCase();
    if (t === "feature")    return "badge--feature";
    if (t === "fix")        return "badge--fix";
    if (t === "issue")      return "badge--issue";
    if (t === "changed")    return "badge--changed";
    if (t === "breaking")   return "badge--breaking";
    if (t === "deprecated") return "badge--deprecated";
    return "badge--default";
  }

  /** Inject badge classes into content h3 elements */
  function decorateContent(html) {
    const container = document.createElement("div");
    container.innerHTML = html;
    container.querySelectorAll("h3").forEach((h3) => {
      h3.classList.add(badgeClass(h3.textContent));
    });
    return container.innerHTML;
  }

  /** Build a truncated plain-text summary for the tweet (max ~180 chars) */
  function tweetSummary(entry) {
    const plain = stripHTML(entry.content).replace(/\s+/g, " ").trim();
    const max = 160;
    const summary = plain.length > max ? plain.slice(0, max) + "…" : plain;
    return `📢 BigQuery update – ${entry.title}\n\n${summary}\n\n${entry.link}`;
  }

  /* ---- Rendering ---- */

  function renderCards(entries) {
    if (entries.length === 0) {
      notesList.innerHTML = `
        <div class="empty-state">
          <div class="empty-state__icon">
            <svg viewBox="0 0 24 24" width="48" height="48" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>
            </svg>
          </div>
          <p class="empty-state__text">No release notes match your search.</p>
        </div>`;
      return;
    }

    notesList.innerHTML = entries
      .map(
        (entry, i) => `
      <article class="note-card" style="animation-delay:${i * 0.04}s" id="note-${i}">
        <div class="note-card__header">
          <div>
            <h2 class="note-card__title">${entry.title}</h2>
            <time class="note-card__date" datetime="${entry.updated}">${formatDate(entry.updated)}</time>
          </div>
          <button class="btn btn--tweet-sm" data-index="${i}" title="Share this update on 𝕏">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
              <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
            </svg>
            Share
          </button>
        </div>
        <div class="note-card__content">${decorateContent(entry.content)}</div>
        <div class="note-card__footer">
          <a class="note-card__link" href="${entry.link}" target="_blank" rel="noopener noreferrer">
            View in docs
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>
              <polyline points="15 3 21 3 21 9"/>
              <line x1="10" y1="14" x2="21" y2="3"/>
            </svg>
          </a>
        </div>
      </article>`
      )
      .join("");
  }

  /* ---- Fetching ---- */

  async function fetchNotes() {
    refreshBtn.classList.add("is-loading");
    refreshBtn.disabled = true;
    errorBanner.hidden = true;
    skeletonLoader.style.display = "";
    notesList.innerHTML = "";
    statusBar.classList.remove("is-visible");

    try {
      const res = await fetch("/api/notes");
      const data = await res.json();

      if (!data.ok) throw new Error(data.error || "Unknown error");

      allEntries = data.entries;
      skeletonLoader.style.display = "none";
      applyFilter();

      statusCount.textContent = `${allEntries.length} release notes`;
      statusUpdated.textContent = `Updated just now`;
      statusBar.classList.add("is-visible");
    } catch (err) {
      skeletonLoader.style.display = "none";
      errorBanner.hidden = false;
      errorText.textContent = `Failed to fetch release notes: ${err.message}`;
    } finally {
      refreshBtn.classList.remove("is-loading");
      refreshBtn.disabled = false;
    }
  }

  /* ---- Search / Filter ---- */

  function applyFilter() {
    const query = searchInput.value.trim().toLowerCase();
    if (!query) {
      renderCards(allEntries);
      return;
    }
    const filtered = allEntries.filter((e) => {
      const text = (e.title + " " + stripHTML(e.content)).toLowerCase();
      return text.includes(query);
    });
    renderCards(filtered);
  }

  let searchDebounce;
  searchInput.addEventListener("input", () => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(applyFilter, 200);
  });

  /* ---- Tweet modal ---- */

  function openTweetModal(entry) {
    const draft = tweetSummary(entry);
    tweetTextarea.value = draft;
    charCount.textContent = draft.length;
    tweetModal.hidden = false;
    tweetTextarea.focus();
    tweetTextarea.setSelectionRange(0, 0);
  }

  function closeTweetModal() {
    tweetModal.hidden = true;
  }

  tweetTextarea.addEventListener("input", () => {
    charCount.textContent = tweetTextarea.value.length;
  });

  modalClose.addEventListener("click", closeTweetModal);
  modalCancel.addEventListener("click", closeTweetModal);

  tweetModal.addEventListener("click", (e) => {
    if (e.target === tweetModal) closeTweetModal();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !tweetModal.hidden) closeTweetModal();
  });

  modalTweet.addEventListener("click", () => {
    const text = encodeURIComponent(tweetTextarea.value);
    window.open(`https://twitter.com/intent/tweet?text=${text}`, "_blank", "noopener,noreferrer,width=600,height=400");
    closeTweetModal();
  });

  /* Delegate click on share buttons */
  notesList.addEventListener("click", (e) => {
    const btn = e.target.closest(".btn--tweet-sm");
    if (!btn) return;
    const idx = parseInt(btn.dataset.index, 10);
    if (allEntries[idx]) openTweetModal(allEntries[idx]);
  });

  /* ---- Refresh button ---- */
  refreshBtn.addEventListener("click", fetchNotes);

  /* ---- Init ---- */
  fetchNotes();
})();
