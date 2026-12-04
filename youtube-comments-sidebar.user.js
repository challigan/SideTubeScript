// ==UserScript==
// @name         YouTube Comments in Sidebar (toggle)
// @namespace    carl.yt-comments-sidebar
// @version      2.11
// @description  Adds Videos / Comments / Chapters tabs to the YouTube top bar; the sidebar shows the chosen one beside the video and scrolls on its own.
// @match        https://www.youtube.com/*
// @run-at       document-idle
// @grant        none
// @updateURL    https://raw.githubusercontent.com/challigan/SideTubeScript/main/youtube-comments-sidebar.user.js
// @downloadURL  https://raw.githubusercontent.com/challigan/SideTubeScript/main/youtube-comments-sidebar.user.js
// ==/UserScript==

(() => {
  'use strict';

  const KEY = 'ytcs-mode';
  const MODES = ['videos', 'comments', 'chapters'];
  const CHAPTER_PANEL_IDS = [
    'engagement-panel-macro-markers-description-chapters', // chapters written by the uploader
    'engagement-panel-macro-markers-auto-chapters',        // YouTube's auto-generated chapters
  ];
  const EXPANDED = 'ENGAGEMENT_PANEL_VISIBILITY_EXPANDED';
  const HIDDEN = 'ENGAGEMENT_PANEL_VISIBILITY_HIDDEN';

  const saved = localStorage.getItem(KEY);
  let mode = MODES.includes(saved) ? saved : 'videos';
  let chaptersAvailable = false;
  let home = null;        // where the comments originally lived, so we can put them back
  let openedPanel = null; // the chapters panel we expanded, so we can close it again

  // YouTube enforces Trusted Types, so no innerHTML anywhere — build with DOM APIs.
  const style = document.createElement('style');
  style.textContent = `
    /* ---- Tabs in the top bar, left of Create ---- */
    #ytcs-tabs { display: none; align-items: center; gap: 8px; margin-right: 12px; }
    html.ytcs-watch #ytcs-tabs { display: flex; }
    /* Copies beside the Like button */
    #ytcs-action-tabs { display: none; align-items: center; align-self: center; gap: 8px; margin-left: 12px; flex: none; }
    html.ytcs-watch #ytcs-action-tabs { display: flex; }
    /* Height comes from the subscribe/bell button (measured in JS), so they line up */
    #ytcs-action-tabs .ytcs-tab {
      height: var(--ytcs-btn-h, 36px);
      line-height: var(--ytcs-btn-h, 36px);
      border-radius: calc(var(--ytcs-btn-h, 36px) / 2);
    }
    /* Tab colours match YouTube's own grey buttons (unselected) and Subscribe button (selected).
       YouTube no longer exposes these as --yt-spec-* variables, so set them per theme:
       YouTube puts a "dark" attribute on <html> in dark theme. */
    html {
      --ytcs-tab-bg: rgba(0,0,0,.05);
      --ytcs-tab-bg-hover: rgba(0,0,0,.1);
      --ytcs-tab-fg: #0f0f0f;
      --ytcs-tab-selected-bg: #0f0f0f;
      --ytcs-tab-selected-fg: #f1f1f1;
    }
    html[dark] {
      --ytcs-tab-bg: rgba(255,255,255,.1);
      --ytcs-tab-bg-hover: rgba(255,255,255,.2);
      --ytcs-tab-fg: #f1f1f1;
      --ytcs-tab-selected-bg: #f1f1f1;
      --ytcs-tab-selected-fg: #0f0f0f;
    }
    .ytcs-tab {
      font: 500 14px/36px Roboto, Arial, sans-serif;
      padding: 0 16px;
      border: none;
      border-radius: 18px;
      cursor: pointer;
      white-space: nowrap;
      background: var(--ytcs-tab-bg);
      color: var(--ytcs-tab-fg);
    }
    .ytcs-tab:hover { background: var(--ytcs-tab-bg-hover); }
    .ytcs-tab[aria-selected="true"] {
      background: var(--ytcs-tab-selected-bg);
      color: var(--ytcs-tab-selected-fg);
    }

    /* ---- Sidebar pinned beside the player; its contents scroll inside it, never the page ---- */
    html.ytcs-watch ytd-watch-flexy[is-two-columns_] #secondary:has(#ytcs-panel) {
      position: sticky;
      top: var(--ytd-masthead-height, 56px);
      align-self: flex-start;
      box-sizing: border-box;
      height: calc(100vh - var(--ytd-masthead-height, 56px));
      padding-bottom: 12px;
    }
    html.ytcs-watch ytd-watch-flexy[is-two-columns_] #secondary:has(#ytcs-panel) #secondary-inner {
      /* Without this, absolutely-positioned bits inside the list escape the scroll box
         and stretch the page, which gave the page its empty scroll space */
      position: relative;
      height: 100%;
      /* 12px wider so the scrollbar sits in the gutter instead of squeezing the videos */
      box-sizing: border-box;
      width: calc(100% + 12px);
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      scrollbar-width: thin;
    }

    /* ---- Comments tab ---- */
    #ytcs-panel { display: none; }
    html.ytcs-comments #ytcs-panel {
      display: flex;
      flex-direction: column;
      box-sizing: border-box;
      height: 100%;
      padding: 4px 0 12px 16px;
    }
    #ytcs-host {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      overflow-x: hidden;
      overflow-y: auto;
      overscroll-behavior: contain;
      padding-right: 16px;
    }
    html.ytcs-comments #secondary-inner > :not(#ytcs-panel) { display: none !important; }

    /* Make the comments fit the sidebar width instead of spilling off the right edge */
    #ytcs-host ytd-comments#comments,
    #ytcs-host ytd-comments#comments #sections,
    #ytcs-host ytd-comments#comments ytd-item-section-renderer,
    #ytcs-host ytd-comments#comments #contents {
      margin-top: 0 !important;
      width: auto !important;
      min-width: 0 !important;
      max-width: 100% !important;
    }
    #ytcs-host #content-text { overflow-wrap: anywhere; }

    /* ---- Chapters tab: YouTube's own chapters panel, filling the sidebar ---- */
    html.ytcs-chapters #secondary-inner > :not(#panels) { display: none !important; }
    html.ytcs-chapters #secondary-inner > #panels { height: 100%; }
    html.ytcs-chapters #panels > ytd-engagement-panel-section-list-renderer:not(.ytcs-chapters-panel) {
      display: none !important;
    }
    html.ytcs-chapters .ytcs-chapters-panel {
      height: 100% !important;
      max-height: none !important;
      margin: 0 !important;
    }
    /* Anything hanging off the bottom of the video/sidebar area is invisible junk;
       clip it so it can't stretch the page. (clip, unlike hidden, keeps the sticky sidebar working) */
    html.ytcs-watch ytd-watch-flexy[is-two-columns_] #columns { overflow-y: clip; }

    /* Player capped so the description sits a little above the bottom of the window */
    html.ytcs-fit ytd-watch-flexy[is-two-columns_]:not([theater]):not([fullscreen]) #player-container-outer {
      max-width: var(--ytcs-player-max-width) !important;
    }

    /* Page scrollbar only when there's something to scroll to */
    html.ytcs-noscroll { overflow-y: hidden !important; scrollbar-width: none; }

    /* Hide the panel's own X; the tabs handle closing it */
    html.ytcs-chapters .ytcs-chapters-panel #visibility-button { display: none !important; }
  `;
  document.head.appendChild(style);

  // ---------- building blocks ----------

  // toggle = clicking the already-selected tab goes back to Videos (used by the copies by the Like button)
  function makeTab(label, m, toggle = false) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ytcs-tab';
    b.textContent = label;
    b.dataset.mode = m;
    b.setAttribute('role', 'tab');
    b.addEventListener('click', () => setMode(toggle && effectiveMode() === m ? 'videos' : m));
    return b;
  }

  function buildTabs() {
    const tabs = document.createElement('div');
    tabs.id = 'ytcs-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.append(makeTab('Videos', 'videos'), makeTab('Comments', 'comments'), makeTab('Chapters', 'chapters'));
    return tabs;
  }

  function buildActionTabs() {
    const tabs = document.createElement('div');
    tabs.id = 'ytcs-action-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.append(makeTab('Comments', 'comments', true), makeTab('Chapters', 'chapters', true));
    return tabs;
  }

  function buildPanel() {
    const panel = document.createElement('div');
    panel.id = 'ytcs-panel';
    const host = document.createElement('div');
    host.id = 'ytcs-host';
    panel.append(host);
    return panel;
  }

  function restoreComments(comments) {
    if (home && home.parent.isConnected) {
      const next = home.next && home.next.parentNode === home.parent ? home.next : null;
      home.parent.insertBefore(comments, next);
    }
  }

  function findChaptersPanel(flexy) {
    for (const id of CHAPTER_PANEL_IDS) {
      const p = flexy.querySelector(`ytd-engagement-panel-section-list-renderer[target-id="${id}"]`);
      if (p) return p;
    }
    return null;
  }

  function hasChapters(panel) {
    if (!panel) return false;
    // The progress bar is split into one segment per chapter; one segment = no chapters.
    // The panel element can linger from a previous video, so this is the real check.
    const segments = document.querySelectorAll('#movie_player .ytp-chapter-hover-container').length;
    return segments > 1 || segments === 0; // 0 = selector changed; trust the panel instead
  }

  function openPanel(p) {
    p.classList.add('ytcs-chapters-panel');
    if (p.getAttribute('visibility') !== EXPANDED) p.setAttribute('visibility', EXPANDED);
    openedPanel = p;
  }

  function closeOpenedPanel() {
    if (!openedPanel) return;
    openedPanel.classList.remove('ytcs-chapters-panel');
    if (openedPanel.isConnected) openedPanel.setAttribute('visibility', HIDDEN);
    openedPanel = null;
  }

  // ---------- state ----------

  function effectiveMode() {
    return mode === 'chapters' && !chaptersAvailable ? 'videos' : mode;
  }

  function applyMode(chPanel) {
    const eff = effectiveMode();
    const root = document.documentElement;
    root.classList.toggle('ytcs-comments', eff === 'comments');
    root.classList.toggle('ytcs-chapters', eff === 'chapters');

    document.querySelectorAll('.ytcs-tab').forEach(b => {
      b.setAttribute('aria-selected', String(b.dataset.mode === eff));
      if (b.dataset.mode === 'chapters') b.style.display = chaptersAvailable ? '' : 'none';
    });

    if (eff === 'chapters' && chPanel) {
      if (openedPanel && openedPanel !== chPanel) closeOpenedPanel();
      openPanel(chPanel);
    } else {
      closeOpenedPanel();
    }
  }

  function setMode(m) {
    mode = m;
    try { localStorage.setItem(KEY, m); } catch {}
    ensure();
  }

  // ---------- main loop ----------

  function ensure() {
    const root = document.documentElement;
    const flexy = document.querySelector('ytd-watch-flexy');
    const comments = flexy && flexy.querySelector('ytd-comments#comments');
    const twoCol = flexy && flexy.hasAttribute('is-two-columns_');
    // Cinema (theater) mode, fullscreen and narrow windows: the script steps aside entirely
    const cinema = flexy && (flexy.hasAttribute('theater') || flexy.hasAttribute('fullscreen'));
    const active = location.pathname === '/watch' && flexy && twoCol && !cinema;

    // Tabs live in the top bar, just left of the Create button
    const end = document.querySelector('ytd-masthead #end');
    let tabs = document.getElementById('ytcs-tabs');
    if (end) {
      if (!tabs) tabs = buildTabs();
      if (tabs.parentElement !== end) end.prepend(tabs);
    }

    // Copies of Comments / Chapters next to the subscribe button (inside the owner row,
    // so they don't disturb the Like/Share row)
    const owner = flexy && flexy.querySelector('ytd-watch-metadata #owner');
    let actionTabs = document.getElementById('ytcs-action-tabs');
    if (owner) {
      if (!actionTabs) actionTabs = buildActionTabs();
      if (actionTabs.parentElement !== owner) owner.append(actionTabs);
    }

    if (!active) {
      root.classList.remove('ytcs-watch', 'ytcs-comments', 'ytcs-chapters', 'ytcs-noscroll', 'ytcs-fit');
      closeOpenedPanel();
      // Put the comments back under the video where YouTube had them
      if (comments && comments.parentElement && comments.parentElement.id === 'ytcs-host') {
        restoreComments(comments);
      }
      return;
    }

    const secondaryInner = flexy.querySelector('#secondary-inner');
    if (!secondaryInner || !comments) return;
    root.classList.add('ytcs-watch');

    let panel = document.getElementById('ytcs-panel');
    if (!panel) panel = buildPanel();
    if (panel.parentElement !== secondaryInner) secondaryInner.prepend(panel);

    const host = panel.querySelector('#ytcs-host');
    if (comments.parentElement !== host) {
      home = { parent: comments.parentElement, next: comments.nextSibling };
      host.appendChild(comments);
    }

    const chPanel = findChaptersPanel(flexy);
    chaptersAvailable = hasChapters(chPanel);
    applyMode(chPanel);
    alignActionTabs(flexy);
    fitPlayer(flexy);
    updatePageScrollbar();
  }

  // Match the Comments / Chapters copies to the bell (subscribe) button's height.
  function alignActionTabs(flexy) {
    const tabs = document.getElementById('ytcs-action-tabs');
    if (!tabs) return;
    const ref = [
      '#owner #notification-preference-button button',
      '#owner #subscribe-button button',
      '#owner #subscribe-button',
    ].map(s => flexy.querySelector('ytd-watch-metadata ' + s))
     .find(e => e && e.getBoundingClientRect().height > 0);
    if (!ref) return;

    const r = ref.getBoundingClientRect();
    const h = Math.round(r.height);
    if (tabs.style.getPropertyValue('--ytcs-btn-h') !== h + 'px') tabs.style.setProperty('--ytcs-btn-h', h + 'px');
  }

  // Size the player so the collapsed description ends BOTTOM_GAP px above the window's
  // bottom edge. YouTube sizes the player from the column width (16:9), so we cap its width.
  const BOTTOM_GAP = 16;
  const MIN_PLAYER_HEIGHT = 300;
  let playerCap = 0;

  function fitPlayer(flexy) {
    const root = document.documentElement;
    if (descriptionExpanded()) return; // keep the size we worked out while collapsed

    const outer = flexy.querySelector('#player-container-outer');
    const primaryInner = flexy.querySelector('#primary-inner');
    const box = flexy.querySelector('ytd-watch-metadata #description') || flexy.querySelector('ytd-watch-metadata');
    if (!outer || !primaryInner || !box) return;

    const playerH = outer.getBoundingClientRect().height;
    const boxBottom = box.getBoundingClientRect().bottom + window.scrollY;
    const targetH = Math.max(MIN_PLAYER_HEIGHT, playerH - (boxBottom - (window.innerHeight - BOTTOM_GAP)));
    const cap = Math.min(Math.floor(targetH * 16 / 9), Math.floor(primaryInner.getBoundingClientRect().width));

    if (root.classList.contains('ytcs-fit') && Math.abs(cap - playerCap) <= 2) return;
    playerCap = cap;
    root.style.setProperty('--ytcs-player-max-width', cap + 'px');
    root.classList.add('ytcs-fit');
    window.dispatchEvent(new Event('resize')); // let the player re-layout the video
  }

  // The page only scrolls while the description is expanded. Collapsed, the page is locked
  // at the top with no scrollbar; whatever overflows below the description is just spacing.
  // Safety net: if the collapsed page overflows by a lot (small window, theater mode),
  // scrolling stays on so the title and description can still be reached.
  const LARGE_OVERFLOW = 200;

  function descriptionExpanded() {
    const expander = document.querySelector('ytd-watch-metadata ytd-text-inline-expander');
    if (!expander) return true; // layout we don't recognise: don't lock anything
    if (expander.hasAttribute('is-expanded')) return true;
    const collapse = expander.querySelector('#collapse');
    return !!(collapse && collapse.offsetParent !== null); // "Show less" visible = expanded
  }

  function updatePageScrollbar() {
    const root = document.documentElement;
    const overflow = root.scrollHeight - window.innerHeight;
    const lock = !descriptionExpanded() && overflow <= LARGE_OVERFLOW;
    if (lock === root.classList.contains('ytcs-noscroll')) return;
    if (lock) window.scrollTo(0, 0);
    root.classList.toggle('ytcs-noscroll', lock);
  }

  // Alt+C cycles through the tabs (ignored while typing)
  document.addEventListener('keydown', e => {
    if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.code !== 'KeyC') return;
    if (!document.documentElement.classList.contains('ytcs-watch')) return; // off in cinema mode etc.
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    const order = chaptersAvailable ? MODES : ['videos', 'comments'];
    const i = order.indexOf(effectiveMode());
    setMode(order[(i + 1) % order.length]);
  }, true);

  // YouTube is a single-page app: re-check on navigation, plus a cheap poll as a safety net
  document.addEventListener('yt-navigate-finish', () => {
    closeOpenedPanel();
    ensure();
    const host = document.getElementById('ytcs-host');
    if (host) host.scrollTop = 0;
    const inner = document.querySelector('ytd-watch-flexy #secondary-inner');
    if (inner) inner.scrollTop = 0;
  });
  // Re-check the page scrollbar straight away when something is clicked (e.g. "more")
  document.addEventListener('click', () => setTimeout(() => {
    if (document.documentElement.classList.contains('ytcs-watch')) updatePageScrollbar();
  }, 150), true);
  window.addEventListener('resize', () => setTimeout(ensure, 150));
  setInterval(ensure, 1000);
  ensure();
})();
