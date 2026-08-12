(function () {
  "use strict";

  /* ── Collections ──────────────────────────────────────── */
  const COLLECTIONS = [
    { id: "agents", label: "AI Agents", noun: "agent", data: window.AGENTS || [] },
    { id: "skills", label: "Agent Skills", noun: "skill", data: window.SKILLS || [] },
    { id: "mcp", label: "MCP Servers", noun: "server", data: window.MCP || [] },
  ];
  const COPY = window.COLLECTION_COPY || {};

  const $ = (id) => document.getElementById(id);
  const grid = $("grid");
  const filters = $("filters");
  const tabsEl = $("tabs");
  const search = $("search");
  const resultsCount = $("results-count");
  const empty = $("empty");
  const reset = $("reset");
  const collectionsGrid = $("collectionsGrid");
  const toggleCollections = $("toggleCollections");

  let activeTab = "agents";
  let activeCategory = "All";
  let query = "";
  let sortMode = "default";
  let showAllCollections = false;

  const total = COLLECTIONS.reduce((n, c) => n + c.data.length, 0);
  const current = () => COLLECTIONS.find((c) => c.id === activeTab);

  /* ── Helpers ──────────────────────────────────────────── */
  function categoriesFor(coll) {
    const counts = {};
    coll.data.forEach((e) => (counts[e.category] = (counts[e.category] || 0) + 1));
    const cats = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));
    return { counts, cats };
  }
  // Identity of the *image* a listing resolves to — GitHub repos under one owner
  // all share an avatar, so this doubles as the dedupe key for logo chips.
  function logoKey(url) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, "");
      if (host === "github.com") return "gh:" + (u.pathname.split("/").filter(Boolean)[0] || "");
      return "d:" + host;
    } catch { return "x:" + url; }
  }
  function logoSources(url) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, "");
      if (host === "github.com") {
        const owner = u.pathname.split("/").filter(Boolean)[0];
        if (owner) return [`https://github.com/${owner}.png?size=128`, `https://icons.duckduckgo.com/ip3/github.com.ico`];
      }
      return [`https://icons.duckduckgo.com/ip3/${host}.ico`, `https://www.google.com/s2/favicons?domain=${host}&sz=128`];
    } catch { return ["", ""]; }
  }
  function shortLabel(url) {
    try {
      const u = new URL(url);
      const host = u.hostname.replace(/^www\./, "");
      if (host === "github.com") {
        const parts = u.pathname.split("/").filter(Boolean);
        return parts.length ? "github.com/" + parts[0] : host;
      }
      return host;
    } catch { return url; }
  }
  // Kept dark enough that the white monogram on top stays legible at every hue.
  function colorFor(name) {
    let h = 0;
    for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 360;
    return `linear-gradient(135deg, hsl(${h} 58% 38%), hsl(${(h + 40) % 360} 58% 30%))`;
  }
  function fmtStars(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, "") + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, "") + "k";
    return "" + n;
  }
  function esc(s) {
    return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  }
  // Split the RAW text on the query, then escape each fragment separately — escaping
  // first would let a match land inside an entity and print a literal "&amp;".
  function highlight(text, q) {
    const raw = String(text);
    if (!q) return esc(raw);
    const re = new RegExp("(" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")", "ig");
    return raw
      .split(re)
      .map((part, i) => (i % 2 ? `<mark>${esc(part)}</mark>` : esc(part)))
      .join("");
  }

  // Remember which logo URLs already resolved, so re-rendering the grid on every
  // keystroke doesn't flash every card back to its monogram.
  const LOADED = new Set();
  window.__iubImg = {
    ok(img) { img.classList.add("loaded"); LOADED.add(img.getAttribute("src")); },
    err(img) {
      const fb = img.dataset.fallback;
      if (fb && img.getAttribute("src") !== fb) { img.dataset.fallback = ""; img.setAttribute("src", fb); }
      else img.remove();
    },
  };

  function logoHtml(entry, cls) {
    const [a, b] = logoSources(entry.url);
    const letter = entry.name.charAt(0).toUpperCase();
    const isCard = cls === "logo";
    const imgCls = (isCard ? "logo-img" : "chip-img") + (LOADED.has(a) ? " loaded" : "");
    return `<span class="${cls}" style="background:${colorFor(entry.name)}">
      <span class="${isCard ? "logo-mono" : "chip-mono"}" aria-hidden="true">${esc(letter)}</span>
      <img class="${imgCls}" src="${esc(a)}" alt="" loading="lazy"
        data-fallback="${esc(b)}" onload="window.__iubImg.ok(this)" onerror="window.__iubImg.err(this)" />
    </span>`;
  }

  /* ── Collections grid ─────────────────────────────────── */
  function buildCollectionCards() {
    const cards = [];
    COLLECTIONS.forEach((coll) => {
      const { counts, cats } = categoriesFor(coll);
      cats.forEach((cat) => {
        const items = coll.data.filter((e) => e.category === cat);
        // Show five visually distinct logos — repos sharing an owner share an avatar.
        const seen = new Set();
        const top = [];
        for (const e of items.slice().sort((a, b) => (b.stars || 0) - (a.stars || 0))) {
          const k = logoKey(e.url);
          if (seen.has(k)) continue;
          seen.add(k);
          top.push(e);
          if (top.length === 5) break;
        }
        const copy = (COPY[coll.label] || {})[cat];
        cards.push({
          tab: coll.id,
          collectionLabel: coll.label,
          category: cat,
          count: counts[cat],
          desc: copy || `${counts[cat]} verified ${coll.noun}s in ${cat}, each linked to its live source.`,
          chips: top,
        });
      });
    });
    return cards.sort((a, b) => b.count - a.count);
  }
  const ALL_CARDS = buildCollectionCards();

  function renderCollections() {
    const list = showAllCollections ? ALL_CARDS : ALL_CARDS.slice(0, 6);
    collectionsGrid.innerHTML = "";
    const frag = document.createDocumentFragment();
    list.forEach((c) => {
      const el = document.createElement("button");
      el.className = "collection";
      el.type = "button";
      el.innerHTML = `
        <span class="collection-label">${esc(c.collectionLabel)} · ${c.count} tools</span>
        <span class="collection-title">${esc(c.category)}</span>
        <span class="collection-desc">${esc(c.desc)}</span>
        <span class="chips">
          ${c.chips.map((e) => logoHtml(e, "chip-logo")).join("")}
          ${c.count > c.chips.length ? `<span class="chip-more">+${c.count - c.chips.length} more</span>` : ""}
        </span>`;
      el.addEventListener("click", () => openCollection(c.tab, c.category));
      frag.appendChild(el);
    });
    collectionsGrid.appendChild(frag);
    $("toggleLabel").textContent = showAllCollections ? "show fewer" : `all ${ALL_CARDS.length} collections`;
  }

  function openCollection(tabId, category) {
    activeTab = tabId;
    activeCategory = category;
    query = "";
    search.value = "";
    syncPlaceholder();
    renderTabs();
    renderFilters();
    renderGrid();
    $("directory").scrollIntoView({ behavior: "smooth", block: "start" });
  }

  /* ── Tabs ─────────────────────────────────────────────── */
  function syncPlaceholder() {
    const c = current();
    search.placeholder = `Search ${c.data.length} ${c.label}…`;
  }
  function selectTab(id, { keepFocus } = {}) {
    activeTab = id;
    activeCategory = "All";
    query = "";
    search.value = "";
    syncPlaceholder();
    renderTabs();
    renderFilters();
    renderGrid();
    if (keepFocus) {
      const i = COLLECTIONS.findIndex((c) => c.id === id);
      const el = tabsEl.children[i];
      if (el) el.focus();
    }
  }

  function renderTabs() {
    tabsEl.innerHTML = "";
    COLLECTIONS.forEach((c, i) => {
      const isActive = c.id === activeTab;
      const btn = document.createElement("button");
      btn.className = "tab" + (isActive ? " active" : "");
      btn.type = "button";
      btn.id = `tab-${c.id}`;
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", isActive ? "true" : "false");
      btn.setAttribute("aria-controls", "grid");
      // Roving tabindex: one stop for the whole tablist, arrows move between tabs.
      btn.tabIndex = isActive ? 0 : -1;
      btn.innerHTML = `<span>${c.label}</span><span class="tab-count">${c.data.length}</span>`;
      btn.addEventListener("click", () => { if (activeTab !== c.id) selectTab(c.id); });
      btn.addEventListener("keydown", (e) => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "Home" ? "first" : e.key === "End" ? "last" : 0;
        if (!d) return;
        e.preventDefault();
        const next = d === "first" ? 0 : d === "last" ? COLLECTIONS.length - 1 : (i + d + COLLECTIONS.length) % COLLECTIONS.length;
        selectTab(COLLECTIONS[next].id, { keepFocus: true });
      });
      tabsEl.appendChild(btn);
    });
  }

  /* ── Sidebar filters ──────────────────────────────────── */
  function renderFilters() {
    const coll = current();
    const { counts, cats } = categoriesFor(coll);
    filters.innerHTML = "";
    const mk = (name, count, isActive) => {
      const b = document.createElement("button");
      b.className = "filter-item" + (isActive ? " active" : "");
      b.type = "button";
      b.setAttribute("aria-pressed", isActive ? "true" : "false");
      b.innerHTML = `<span>${esc(name)}</span><span class="filter-count">${count}</span>`;
      b.addEventListener("click", () => {
        const idx = Array.prototype.indexOf.call(filters.children, b);
        const hadFocus = document.activeElement === b;
        activeCategory = name === "All" ? "All" : name;
        renderFilters();
        renderGrid();
        // The list is rebuilt, so move focus onto the replacement node.
        if (hadFocus && filters.children[idx]) filters.children[idx].focus();
      });
      return b;
    };
    filters.appendChild(mk("All", coll.data.length, activeCategory === "All"));
    cats.forEach((cat) => filters.appendChild(mk(cat, counts[cat], cat === activeCategory)));
  }

  /* ── Listing grid ─────────────────────────────────────── */
  function renderGrid() {
    const coll = current();
    const q = query.trim().toLowerCase();
    let list = coll.data.filter((a) => {
      const inCat = activeCategory === "All" || a.category === activeCategory;
      const inSearch =
        !q ||
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q);
      return inCat && inSearch;
    });

    if (sortMode === "stars") list = list.slice().sort((a, b) => (b.stars || 0) - (a.stars || 0));
    else if (sortMode === "az") list = list.slice().sort((a, b) => a.name.localeCompare(b.name));

    grid.innerHTML = "";
    grid.setAttribute("aria-labelledby", "tab-" + activeTab);
    empty.hidden = list.length > 0;

    const frag = document.createDocumentFragment();
    list.forEach((a) => {
      const card = document.createElement("a");
      card.className = "card";
      card.href = a.url;
      card.target = "_blank";
      card.rel = "noopener noreferrer";
      card.innerHTML = `
        <div class="card-top">
          ${logoHtml(a, "logo")}
          <div class="card-head">
            <div class="card-name"><span class="card-name-text">${highlight(a.name, query.trim())}</span>${a.tag ? `<span class="tag">${esc(a.tag)}</span>` : ""}</div>
            <div class="card-cat">${esc(a.category)}</div>
          </div>
          ${typeof a.stars === "number"
            ? `<span class="card-stars" title="${a.stars.toLocaleString()} GitHub stars">
                 <svg viewBox="0 0 24 24" width="11" height="11" fill="currentColor" aria-hidden="true"><path d="m12 17.27 6.18 3.73-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z"/></svg>
                 ${fmtStars(a.stars)}</span>`
            : ""}
        </div>
        <p class="card-desc">${highlight(a.description, query.trim())}</p>
        <div class="card-foot">
          Open
          <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7M9 7h8v8"/></svg>
          <span class="card-domain">${esc(shortLabel(a.url))}</span>
        </div>`;
      frag.appendChild(card);
    });
    grid.appendChild(frag);

    const noun = list.length === 1 ? coll.noun : coll.noun + "s";
    let label = `Showing ${list.length} ${noun}`;
    if (activeCategory !== "All") label += ` in ${activeCategory}`;
    if (q) label += ` matching “${query.trim()}”`;
    resultsCount.textContent = label;
  }

  /* ── Events ───────────────────────────────────────────── */
  search.addEventListener("input", (e) => { query = e.target.value; renderGrid(); });
  $("sort").addEventListener("change", (e) => { sortMode = e.target.value; renderGrid(); });
  reset.addEventListener("click", () => {
    query = ""; activeCategory = "All"; search.value = "";
    renderFilters(); renderGrid();
  });
  toggleCollections.addEventListener("click", (e) => {
    e.preventDefault();
    showAllCollections = !showAllCollections;
    toggleCollections.setAttribute("aria-expanded", showAllCollections ? "true" : "false");
    renderCollections();
  });
  document.querySelectorAll("[data-tab]").forEach((el) => {
    el.addEventListener("click", () => {
      const id = el.getAttribute("data-tab");
      if (!COLLECTIONS.some((c) => c.id === id)) return;
      // Always reset — a nav click on the current tab must still clear any
      // category/search the user drilled into, not silently do nothing.
      selectTab(id);
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "/" && document.activeElement !== search) { e.preventDefault(); search.focus(); }
    if (e.key === "Escape" && document.activeElement === search) {
      search.value = ""; query = ""; renderGrid(); search.blur();
    }
  });
  const header = $("siteHeader");
  const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  /* ── Init ─────────────────────────────────────────────── */
  $("mAgents").textContent = COLLECTIONS[0].data.length;
  $("mSkills").textContent = COLLECTIONS[1].data.length;
  $("mMcp").textContent = COLLECTIONS[2].data.length;
  $("totalLabel").textContent = `${total} tools`;
  $("badgeText").textContent = `${total} tools, checked by hand`;

  syncPlaceholder();
  renderCollections();
  renderTabs();
  renderFilters();
  renderGrid();
})();
