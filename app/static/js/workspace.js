/**
 * UHAI WORKSPACE — one screen per dashboard section, laid out like the
 * Global Cancer Observatory's data visualisation tool:
 *
 *   rail      the views in this section, as round icon buttons in groups
 *   panel     "Display" (what to show, filters, reset) and "About this view"
 *   viz       Graphic / Table tabs, Download and Copy link, a sentence title,
 *             a few key figures, then one large chart
 *
 * A view is { key, label, icon, group, description, filters, hints,
 *             controls(api) -> [control], load(api) -> result }.
 *
 * control = { key, label, type: 'seg' | 'select', options: [[value, label]], value?, resets?: [keys] }
 *
 * result  = { title, subtitle, source, figures: [{ label, value, unit, note, alert }],
 *             chart(canvas) | html | map(el) -> cleanup, height,
 *             table: { cols, rows, totalLast }, controls: [control] (shown after the data loads),
 *             notes: [text], banner: html, empty: bool }
 */
window.UhaiWorkspace = (function () {
  'use strict';

  const U = window.UhaiUI;
  const C = window.UhaiCharts;

  // Line icons, 24×24, drawn with currentColor
  const ICONS = {
    bars: '<path d="M4 20V11M10 20V5M16 20v-8M22 20H2"/>',
    stack: '<path d="M5 20v-6h4v6M5 14V9h4v5M11 20v-9h4v9M11 11V5h4v6M17 20v-4h4v4M17 16v-6h4v6"/>',
    pair: '<path d="M4 20V9h3v11M8 20V5h3v15M14 20v-8h3v8M18 20V7h3v13M2 20h20"/>',
    line: '<path d="M3 17l5-6 4 3 5-7 4 4M3 21h18"/>',
    hbar: '<path d="M4 4v16M4 7h12M4 12h16M4 17h8"/>',
    donut: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="3.5"/><path d="M12 3.5V8.5"/>',
    map: '<path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2z"/><path d="M9 4v14M15 6v14"/>',
    funnel: '<path d="M3 4h18l-7 8v6l-4 2v-8z"/>',
    heat: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1" fill="currentColor" fill-opacity=".35"/><rect x="3" y="14" width="7" height="7" rx="1" fill="currentColor" fill-opacity=".35"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    explore: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21M8 12v-2M10.5 12V8M13 12v-3"/>',
    scale: '<path d="M12 3v18M5 21h14M4 8h16M7 8l-3 6a3 3 0 0 0 6 0zM17 8l-3 6a3 3 0 0 0 6 0z"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-3.6 2.9-6.5 6.5-6.5s6.5 2.9 6.5 6.5"/><circle cx="17" cy="9" r="2.5"/><path d="M16 13.6c3.1-.4 5.5 2.1 5.5 5.4"/>',
    drop: '<path d="M12 3c4 5 6.5 8.4 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 11.4 8 8 12 3z"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    report: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h4"/>',
    hospital: '<rect x="4" y="4" width="16" height="17" rx="2"/><path d="M12 8v6M9 11h6M9 21v-3h6v3"/>',
    reason: '<path d="M4 5h16v11H9l-5 4z"/><path d="M8 9h8M8 12h5"/>',
    forecast: '<path d="M3 17l5-5 4 3 4-5"/><path d="M16 10l5-4" stroke-dasharray="2 2.5"/><path d="M3 21h18"/>',
    county: '<path d="M4 6l5-2 6 2 5-2v14l-5 2-6-2-5 2z"/><circle cx="12" cy="11" r="2"/>'
  };
  const icon = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k] || ICONS.bars}</svg>`;

  const DOWNLOAD = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v10M6 9l4 4 4-4M4 16h12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const LINK = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M8.5 11.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5l-1 1M11.5 8.5a3.5 3.5 0 0 0-5 0L4 11a3.5 3.5 0 0 0 5 5l1-1" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';

  // ------------------------------------------------------------------
  // Controls
  // ------------------------------------------------------------------
  function controlHtml(c, value) {
    const id = 'wc-' + c.key;
    if (c.type === 'select') {
      return `<div class="ws-group">
        <label class="ws-group__title" for="${id}">${U.esc(c.label)}</label>
        <select class="field-select" id="${id}" data-wc="${c.key}">
          ${c.options.map(([v, l]) => `<option value="${U.esc(v)}" ${v === value ? 'selected' : ''}>${U.esc(l)}</option>`).join('')}
        </select></div>`;
    }
    return `<div class="ws-group" role="group" aria-labelledby="${id}">
      <p class="ws-group__title" id="${id}">${U.esc(c.label)}</p>
      <div class="ws-seg ${c.options.length > 3 ? 'ws-seg--wrap' : ''}">
        ${c.options.map(([v, l]) => `<button type="button" class="ws-seg__btn ${v === value ? 'is-on' : ''}" aria-pressed="${v === value}"
          data-wc="${c.key}" data-value="${U.esc(v)}">${U.esc(l)}</button>`).join('')}
      </div></div>`;
  }

  /** Keep each control's value valid; fall back to its default or first option */
  function settle(controls, ctl) {
    controls.forEach(c => {
      const ok = c.options.some(([v]) => v === ctl[c.key]);
      if (!ok) ctl[c.key] = c.value !== undefined && c.options.some(([v]) => v === c.value) ? c.value : (c.options[0] || [])[0];
    });
  }

  // ------------------------------------------------------------------
  // Page
  // ------------------------------------------------------------------
  function page(def) {
    const keys = [...new Set(def.views.flatMap(v => v.filters || []))];
    return {
      title: def.title,
      filters: keys,
      ownFilters: true,
      mount: ctx => mount(ctx, def)
    };
  }

  function mount(ctx, def) {
    const st = ctx.state;
    st.ctl = st.ctl || {};
    st.vtab = st.vtab || 'graphic';
    const views = def.views;
    const wanted = ctx.params && ctx.params.get('view');
    let view = views.find(v => v.key === wanted) || views.find(v => v.key === st.view) || views[0];
    let result = null, token = 0, cleanup = null, controls = [];

    const groups = [];
    views.forEach(v => {
      const g = groups.find(x => x.name === (v.group || ''));
      if (g) g.views.push(v); else groups.push({ name: v.group || '', views: [v] });
    });

    ctx.el.innerHTML = `
      <div class="ws">
        <header class="ws-head">
          <h1 class="ws-head__title">${U.esc(def.title)}</h1>
          ${def.lead ? `<p class="ws-head__lead">${def.lead}</p>` : ''}
        </header>
        <div class="ws-grid ${views.length < 2 ? 'ws-grid--norail' : ''}">
          <nav class="ws-rail" aria-label="${U.esc(def.title)}: views">
            ${groups.map(g => `
              <div class="ws-rail__group">
                ${g.name ? `<span class="ws-rail__label">${U.esc(g.name)}</span>` : ''}
                <div class="ws-rail__items">
                  ${g.views.map(v => `
                    <button type="button" class="ws-rail__btn" data-view="${v.key}" aria-pressed="false" title="${U.esc(v.label)}">
                      <span class="ws-rail__icon">${icon(v.icon)}</span><span class="ws-rail__text">${U.esc(v.label)}</span>
                    </button>`).join('')}
                </div>
              </div>`).join('')}
          </nav>

          <aside class="ws-panel" aria-label="Chart options">
            <button type="button" class="ws-panel__toggle" aria-expanded="false" data-ws-ptoggle>
              <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h14M6 10h8M8 15h4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
              Display options
            </button>
            <div class="ws-panel__inner">
              <div class="ws-ptabs" role="tablist" aria-label="Options">
                <button type="button" role="tab" class="ws-ptab is-on" aria-selected="true" data-ptab="display">Display</button>
                <button type="button" role="tab" class="ws-ptab" aria-selected="false" data-ptab="about">About this view</button>
              </div>
              <div class="ws-panel__body" data-ptab-panel="display">
                <p class="ws-panel__desc" data-ws-desc></p>
                <div data-ws-controls></div>
                <div data-ws-late></div>
                <div class="ws-group" data-ws-fwrap>
                  <p class="ws-group__title">Filters</p>
                  <div class="ws-filters" data-ws-filters></div>
                </div>
                <p class="ws-fixed" data-ws-fixed hidden>These figures come from fixed reports, so the filters do not apply.</p>
                <button type="button" class="ws-reset" data-ws-reset>Reset</button>
              </div>
              <div class="ws-panel__body" data-ptab-panel="about" hidden>
                <div class="ws-about" data-ws-about></div>
              </div>
            </div>
          </aside>

          <section class="ws-viz" aria-labelledby="ws-title">
            <header class="ws-viz__bar">
              <div class="ws-vtabs" role="tablist" aria-label="Show as">
                <button type="button" role="tab" class="ws-vtab" data-vtab="graphic">Graphic</button>
                <button type="button" role="tab" class="ws-vtab" data-vtab="table">Table</button>
              </div>
              <div class="ws-viz__tools">
                <button type="button" class="ws-tool" data-ws-download>${DOWNLOAD}<span>Download</span></button>
                <button type="button" class="ws-tool ws-tool--link" data-ws-copy>${LINK}<span data-copy-label>Copy link</span></button>
              </div>
            </header>
            <div class="ws-viz__titles">
              <h2 class="ws-viz__title" id="ws-title" data-ws-title></h2>
              <p class="ws-viz__sub" data-ws-sub></p>
              <p class="ws-viz__source" data-ws-source></p>
            </div>
            <div data-ws-banner></div>
            <dl class="ws-figs" data-ws-figs></dl>
            <div class="ws-viz__body" data-ws-body>${U.state('loading', 'Loading…')}</div>
          </section>
        </div>
      </div>`;

    const q = s => ctx.el.querySelector(s);
    const api = {
      get ctl() { return st.ctl[view.key]; },
      get filters() { return ctx.filters; },
      ctx, service: ctx.service, catalog: ctx.catalog, meta: ctx.meta, locations: ctx.locations
    };

    // ---- rail
    ctx.el.querySelectorAll('[data-view]').forEach(b => b.addEventListener('click', () => {
      const v = views.find(x => x.key === b.dataset.view);
      if (v && v !== view) select(v);
    }));

    // ---- panel tabs and mobile toggle
    ctx.el.querySelectorAll('[data-ptab]').forEach(b => b.addEventListener('click', () => {
      ctx.el.querySelectorAll('[data-ptab]').forEach(x => { const on = x === b; x.classList.toggle('is-on', on); x.setAttribute('aria-selected', String(on)); });
      ctx.el.querySelectorAll('[data-ptab-panel]').forEach(p => { p.hidden = p.dataset.ptabPanel !== b.dataset.ptab; });
    }));
    const ptoggle = q('[data-ws-ptoggle]');
    ptoggle.addEventListener('click', () => {
      const open = ptoggle.getAttribute('aria-expanded') !== 'true';
      ptoggle.setAttribute('aria-expanded', String(open));
      q('.ws-panel').classList.toggle('is-open', open);
    });

    // ---- viz tabs and tools
    ctx.el.querySelectorAll('[data-vtab]').forEach(b => b.addEventListener('click', () => { st.vtab = b.dataset.vtab; draw(); }));
    q('[data-ws-download]').addEventListener('click', () => {
      if (result && result.table) U.downloadCsv(result.title || view.label, result.table.cols, result.table.rows);
    });
    q('[data-ws-copy]').addEventListener('click', async () => {
      const label = q('[data-copy-label]');
      try { await navigator.clipboard.writeText(location.href); label.textContent = 'Link copied'; }
      catch (e) { label.textContent = 'Copy the address bar'; }
      setTimeout(() => { label.textContent = 'Copy link'; }, 2200);
    });
    q('[data-ws-reset]').addEventListener('click', () => {
      st.ctl[view.key] = {};
      if ((view.filters || []).length) ctx.onResetFilters(); else refresh();
    });

    // ---- a control changed (event delegation; controls are re-rendered on every refresh)
    const onControl = (key, value) => {
      const c = controls.concat((result && result.controls) || []).find(x => x.key === key);
      const ctl = st.ctl[view.key];
      ctl[key] = value;
      (c && c.resets || []).forEach(k => delete ctl[k]);
      refresh();
    };
    ctx.el.querySelector('.ws-panel').addEventListener('click', e => {
      const b = e.target.closest('button[data-wc]');
      if (b) onControl(b.dataset.wc, b.dataset.value);
    });
    ctx.el.querySelector('.ws-panel').addEventListener('change', e => {
      const s = e.target.closest('select[data-wc]');
      if (s) onControl(s.dataset.wc, s.value);
    });

    function select(v) {
      view = v;
      st.view = v.key;
      st.ctl[v.key] = st.ctl[v.key] || {};
      ctx.setParam('view', v.key);
      ctx.el.querySelectorAll('[data-view]').forEach(b => {
        const on = b.dataset.view === v.key;
        b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on));
      });
      q('[data-ws-desc]').textContent = v.description || '';
      const fkeys = v.filters || [];
      q('[data-ws-fwrap]').hidden = !fkeys.length;
      q('[data-ws-fixed]').hidden = !!fkeys.length || v.noFixedNote;
      ctx.renderFilters(fkeys.length ? q('[data-ws-filters]') : null, fkeys, v.hints);
      refresh();
    }

    async function refresh() {
      const my = ++token;
      const body = q('[data-ws-body]');
      body.classList.add('is-loading');
      try {
        const ctl = st.ctl[view.key];
        controls = typeof view.controls === 'function' ? await view.controls(api) : (view.controls || []);
        if (my !== token) return;
        settle(controls, ctl);
        q('[data-ws-controls]').innerHTML = controls.map(c => controlHtml(c, ctl[c.key])).join('');
        const r = await view.load(api);
        if (my !== token) return;
        if (r.controls) {
          settle(r.controls, ctl);
          // A late control may change what load() returns (e.g. chart type); load again once if so
          if (r.controls.some(c => r.used && r.used[c.key] !== undefined && r.used[c.key] !== ctl[c.key])) { refresh(); return; }
        }
        result = r;
        q('[data-ws-late]').innerHTML = (r.controls || []).map(c => controlHtml(c, ctl[c.key])).join('');
        draw();
      } catch (err) {
        if (my !== token) return;
        console.error(err);
        result = null;
        body.classList.remove('is-loading');
        body.style.height = '';
        body.innerHTML = U.state('error', `<b>This view could not be loaded.</b><br>${U.esc(err.message || '')}`,
          '<button type="button" class="btn btn--outline btn--sm" data-ws-retry>Try again</button>');
        body.querySelector('[data-ws-retry]').addEventListener('click', refresh);
      }
    }

    function figuresHtml(figs) {
      return (figs || []).map(f => `
        <div class="ws-fig ${f.alert ? 'ws-fig--alert' : ''}">
          <dt>${U.esc(f.label)}</dt>
          <dd><span class="ws-fig__value">${f.value}</span>${f.unit ? `<span class="ws-fig__unit">${U.esc(f.unit)}</span>` : ''}</dd>
          ${f.note ? `<dd class="ws-fig__note">${f.note}</dd>` : ''}
        </div>`).join('');
    }

    function draw() {
      const r = result;
      if (!r) return;
      const body = q('[data-ws-body]');
      if (cleanup) { try { cleanup(); } catch (e) { /* map already gone */ } cleanup = null; }
      C.destroy('ws-chart');

      q('[data-ws-title]').textContent = r.title || view.label;
      q('[data-ws-sub]').innerHTML = r.subtitle || '';
      q('[data-ws-source]').innerHTML = r.source ? `Source: ${r.source}` : '';
      q('[data-ws-banner]').innerHTML = r.banner || '';
      q('[data-ws-figs]').innerHTML = figuresHtml(r.figures);
      q('[data-ws-about]').innerHTML = `
        ${view.description ? `<p>${U.esc(view.description)}</p>` : ''}
        ${r.source ? `<p class="ws-about__src"><b>Source</b><br>${r.source}</p>` : ''}
        ${(r.notes || []).length ? `<p class="ws-about__h">Notes</p><ul>${r.notes.map(n => `<li>${U.esc(n)}</li>`).join('')}</ul>` : ''}`;

      const hasTable = !!(r.table && r.table.cols);
      const tab = st.vtab === 'table' && hasTable ? 'table' : 'graphic';
      ctx.el.querySelectorAll('[data-vtab]').forEach(b => {
        const on = b.dataset.vtab === tab;
        b.classList.toggle('is-on', on); b.setAttribute('aria-selected', String(on));
        if (b.dataset.vtab === 'table') b.disabled = !hasTable;
      });
      q('[data-ws-download]').disabled = !hasTable || !r.table.rows.length;

      body.classList.remove('is-loading');
      if (r.empty) {
        body.style.height = '';
        const canReset = (view.filters || []).length;
        body.innerHTML = U.state('empty', '<b>No records match these choices.</b><br>Try a wider period or clear a filter.',
          canReset ? '<button type="button" class="btn btn--outline btn--sm" data-ws-empty>Reset filters</button>' : '');
        const b = body.querySelector('[data-ws-empty]');
        if (b) b.addEventListener('click', ctx.onResetFilters);
        return;
      }
      if (tab === 'table') {
        body.style.height = '';
        body.innerHTML = U.tableHtml(r.table.cols, r.table.rows, { totalLast: !!r.table.totalLast, caption: r.title });
        return;
      }
      if (r.html !== undefined) { body.style.height = ''; body.innerHTML = `<div class="ws-html">${r.html}</div>`; return; }
      body.style.height = (r.height || 500) + 'px';
      if (r.map) {
        body.innerHTML = '<div class="ws-map" role="region" aria-label="Map"></div>';
        cleanup = r.map(body.querySelector('.ws-map')) || null;
        return;
      }
      if (!C.ready()) {
        body.style.height = '';
        body.innerHTML = U.state('error', '<b>The chart library could not load.</b> Use the Table tab for the figures.');
        return;
      }
      body.innerHTML = `<canvas id="ws-chart" role="img" aria-label="${U.esc(r.title || view.label)}. The Table tab lists the values."></canvas>`;
      r.chart(body.querySelector('canvas'));
    }

    select(view);

    return {
      update(next) {
        ctx.filters = next.filters;
        if ((view.filters || []).length) refresh();
      },
      destroy() { if (cleanup) cleanup(); }
    };
  }

  return { page, icon, ICONS };
})();
