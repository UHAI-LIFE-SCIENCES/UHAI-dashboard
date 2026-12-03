/**
 * UHAI BLOOD SUPPLY CHAIN STRENGTHENING — routing, shared filter state and page lifecycle.
 * Pages read data only through UhaiData (the data service).
 */
(function () {
  'use strict';

  const U = window.UhaiUI;
  const Pages = window.UhaiPages;
  const view = document.getElementById('view');
  const filtersEl = document.getElementById('filters');
  const BASE_TITLE = document.title;            // "UHAI Blood Supply Chain Strengthening · <tagline>", from the template

  // Older links (from the previous dashboard layout) still land somewhere sensible
  const ALIASES = {
    '': 'overview', home: 'overview', 'over-time': 'overview', 'blood-groups': 'overview',
    transfusion: 'transfusions', forecasting: 'forecast', 'data-quality': 'about', quality: 'about'
  };
  const HASH_KEYS = { blood_group: 'bg', product: 'product', facility: 'facility', donor_type: 'dt', channel: 'ch' };

  const app = {
    meta: null, catalog: null, filters: null, route: null, page: null, pageState: {},
    params: {},                                   // extra hash parameters owned by the page (e.g. view)
    filterHost: null, filterKeys: [], filterHints: null   // where a workspace page shows its filters
  };

  // ------------------------------------------------------------------
  // URL <-> state
  // ------------------------------------------------------------------
  function parseHash() {
    const raw = window.location.hash.replace(/^#\/?/, '');
    const [route, qs] = raw.split('?');
    const key = ALIASES[route] !== undefined ? ALIASES[route] : route;
    return { route: Pages[key] ? key : 'overview', params: new URLSearchParams(qs || '') };
  }

  function filtersFromParams(p) {
    const f = U.defaultFilters(app.meta);
    if (p.get('from')) f.from = p.get('from');
    if (p.get('to')) f.to = p.get('to');
    Object.entries(HASH_KEYS).forEach(([k, short]) => { f[k] = (p.get(short) || '').split('|').filter(Boolean); });
    return f;
  }

  function writeHash() {
    const f = app.filters, p = new URLSearchParams();
    if (f.from !== app.meta.date_range.min) p.set('from', f.from);
    if (f.to !== app.meta.date_range.max) p.set('to', f.to);
    Object.entries(HASH_KEYS).forEach(([k, short]) => { if (f[k].length) p.set(short, f[k].join('|')); });
    Object.entries(app.params).forEach(([k, v]) => { if (v) p.set(k, v); });
    const qs = p.toString();
    const hash = '#/' + app.route + (qs ? '?' + qs : '');
    if (window.location.hash !== hash) history.replaceState(null, '', hash);
  }

  // ------------------------------------------------------------------
  // Data source status (API vs mock) — always visible
  // ------------------------------------------------------------------
  function showSource(status) {
    if (status.kind === 'api') return;
    const banner = document.getElementById('source-banner');
    banner.hidden = false;
    banner.textContent = 'Live data could not be reached, so offline sample figures are shown.';
  }

  // ------------------------------------------------------------------
  // Navigation
  // ------------------------------------------------------------------
  function setActiveNav(route) {
    document.querySelectorAll('#tabs a[data-route]').forEach(a => {
      const on = a.dataset.route === route;
      a.classList.toggle('is-active', on);
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      // On narrow screens the section bar scrolls sideways: keep the current section in sight
      if (on && a.parentElement.parentElement.scrollWidth > a.parentElement.parentElement.clientWidth) {
        const list = a.parentElement.parentElement;
        list.scrollLeft = a.offsetLeft - (list.clientWidth - a.offsetWidth) / 2;
      }
    });
  }

  // ------------------------------------------------------------------
  // Page lifecycle
  // ------------------------------------------------------------------
  function renderFilterBar(opts) {
    const page = Pages[app.route];
    // Workspace pages show the filters inside their control panel, for the view on screen
    if (page.ownFilters) {
      filtersEl.hidden = true; filtersEl.innerHTML = '';
      if (!app.filterHost || !app.filterHost.isConnected || !app.filterKeys.length) return;
      U.filterBar(app.filterHost, { filters: app.filters, meta: app.meta, keys: app.filterKeys, hints: app.filterHints, onChange: setFilters });
      if (opts && opts.keepOpen) U.reopen(app.filterHost, opts.keepOpen);
      return;
    }
    filtersEl.hidden = !page.filters.length;
    if (!page.filters.length) { filtersEl.innerHTML = ''; return; }
    U.filterBar(filtersEl, {
      filters: app.filters, meta: app.meta, keys: page.filters, hints: page.hints, noDateNote: page.noDateNote,
      onChange: setFilters
    });
    if (opts && opts.keepOpen) U.reopen(filtersEl, opts.keepOpen);
  }

  function setFilters(next, opts) {
    app.filters = next;
    writeHash();
    renderFilterBar(opts);
    if (app.page) app.page.update({ filters: app.filters });
  }

  function mount(route, params) {
    if (app.page && app.page.destroy) { try { app.page.destroy(); } catch (e) { /* already gone */ } }
    window.UhaiCharts.destroyAll();
    U.closePopover();
    app.route = route;
    app.params = {};
    app.filterHost = null; app.filterKeys = []; app.filterHints = null;
    const page = Pages[route];
    app.pageState[route] = app.pageState[route] || {};
    setActiveNav(route);
    writeHash();
    document.title = page.title + ' · ' + BASE_TITLE;
    renderFilterBar();

    view.classList.remove('is-entering');
    void view.offsetWidth;                       // restart the fade-in
    view.classList.add('is-entering');
    try {
      app.page = page.mount({
        el: view, meta: app.meta, catalog: app.catalog, filters: app.filters, service: UhaiData,
        state: app.pageState[route], locations: () => UhaiData.locations(),
        params: params || new URLSearchParams(),
        setParam: (k, v) => { app.params[k] = v; writeHash(); },
        renderFilters: (host, keys, hints) => {
          app.filterHost = host; app.filterKeys = keys || []; app.filterHints = hints || null;
          if (host) host.innerHTML = '';
          renderFilterBar();
        },
        onResetFilters: () => setFilters(U.defaultFilters(app.meta))
      });
      U.countUpCards(view);
    } catch (err) {
      console.error(err);
      view.innerHTML = U.state('error', `<b>This section could not be displayed.</b><br>${U.esc(err.message)}`);
    }
  }

  function onHashChange() {
    const { route, params } = parseHash();
    const hasFilters = [...params.keys()].length > 0;
    if (route !== app.route) {
      if (hasFilters) app.filters = filtersFromParams(params);
      mount(route, params);
    } else if (hasFilters) {
      const f = filtersFromParams(params);
      if (JSON.stringify(f) !== JSON.stringify(app.filters)) setFilters(f);
    }
  }

  // ------------------------------------------------------------------
  // Boot
  // ------------------------------------------------------------------
  async function boot() {
    try {
      showSource(await UhaiData.init());
      [app.meta, app.catalog] = await Promise.all([UhaiData.meta(), UhaiData.catalog()]);
      const { route, params } = parseHash();
      app.filters = filtersFromParams(params);
      window.addEventListener('hashchange', onHashChange);
      mount(route, params);
    } catch (err) {
      console.error(err);
      view.innerHTML = U.state('error', `<b>The dashboard could not start.</b><br>${U.esc(err.message)}`,
        '<button type="button" class="btn btn--primary btn--sm" onclick="location.reload()">Reload</button>');
    }
  }

  boot();
})();
