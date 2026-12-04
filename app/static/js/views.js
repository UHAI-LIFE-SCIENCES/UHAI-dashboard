/**
 * UHAI VIEWS — what each dashboard section can show, one view at a time.
 * Laid out by workspace.js (rail of views, control panel, one large chart).
 *
 * Three kinds of data:
 *   reported   posted RBTC Eldoret / national figures (services/reported_figures.js)
 *   REDCap     monthly blood bank and MTRH reports and paediatric patient orders,
 *              totals only, from GET /api/reports (built by tools/build_reports.py)
 *   records    record-level data from the API; these views take the filters
 */
window.UhaiViews = (function () {
  'use strict';

  const U = window.UhaiUI;
  const C = window.UhaiCharts;
  const X = window.UhaiExplorer;
  const F = window.UhaiForecast;
  const W = window.UhaiWorkspace;

  const n0 = v => U.num(v, 0);
  const n1 = v => U.num(v, 1);
  const pct = v => (v === null || v === undefined || Number.isNaN(v)) ? '—' : C.fmt(v, '%');
  const share = (a, b) => (a === null || a === undefined || !b) ? null : 100 * a / b;
  const mLabel = m => U.dateLabel(m);
  const sum = (rows, key) => {
    const vals = rows.map(r => r[key]).filter(v => v !== null && v !== undefined);
    return vals.length ? vals.reduce((a, v) => a + v, 0) : null;
  };
  const periodOf = f => `${U.dateLabel(f.from)} – ${U.dateLabel(f.to)}`;
  const RECORDS_SRC = 'UHAI dashboard records (one row per donation, unit, delivery or request)';
  const SHOW_AS = { key: 'show', label: 'Show values as', type: 'seg', options: [['units', 'Units'], ['share', '% of month']] };
  const CHART_TIME = { key: 'chart', label: 'Chart', type: 'seg', options: [['bars', 'Bars'], ['line', 'Line']] };

  // ==================================================================
  // REDCap monthly reports
  // ==================================================================
  let reportsReq = null;
  function reports() {
    if (!reportsReq) {
      const base = (window.UHAI_CONFIG && window.UHAI_CONFIG.apiBase) || '';
      reportsReq = fetch(base + '/api/reports', { headers: { Accept: 'application/json' } }).then(async res => {
        if (res.status === 401) {
          window.location.assign('/login?next=' + encodeURIComponent(location.pathname + location.hash));
          throw new Error('Please log in.');
        }
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(body.error || 'HTTP ' + res.status);
        return body;
      }).catch(err => { reportsReq = null; throw err; });
    }
    return reportsReq;
  }

  const productLabel = (R, key) => (R.products.find(p => p.key === key) || {}).label || key;
  const productColor = (R, key) => C.CATEGORICAL[Math.max(0, R.products.findIndex(p => p.key === key)) % C.CATEGORICAL.length];
  const spanOf = rows => {
    const ms = [...new Set(rows.map(r => r.month))].sort();
    return ms.length ? `${mLabel(ms[0])} – ${mLabel(ms[ms.length - 1])}` : '';
  };
  const REDCAP_SRC = () => 'REDCap, “Transfusion Needs in Paediatric Cancer Patients at MTRH”';

  /** a − b, or null when either is missing or the result would be negative */
  const minus = (a, b) => (a === null || a === undefined || b === null || b === undefined || a - b < 0) ? null : a - b;

  // Who ordered: all hospitals (blood bank report), MTRH (its own report), every other hospital (the difference)
  const HOSPITALS = [
    ['all', 'All hospitals'],
    ['mtrh', 'MTRH'],
    ['other', 'Other hospitals']
  ];
  const HOSPITAL_SRC = { all: 'blood bank report', mtrh: 'MTRH report', other: 'blood bank total minus MTRH' };

  function orderRows(R, fac, product) {
    const bb = R.blood_bank.rows.filter(r => r.product === product);
    const mt = R.mtrh.rows.filter(r => r.product === product);
    const pick = r => ({ month: r.month, requested: r.requested, supplied: r.supplied, deficit: r.deficit });
    if (fac === 'all') return bb.map(pick);
    if (fac === 'mtrh') return mt.map(pick);
    return bb.map(r => {
      const m = mt.find(x => x.month === r.month) || {};
      const requested = minus(r.requested, m.requested), supplied = minus(r.supplied, m.supplied);
      return { month: r.month, requested, supplied, deficit: requested === null || supplied === null ? null : Math.max(requested - supplied, 0) };
    });
  }

  function orderTotals(rows) {
    const both = rows.filter(r => r.requested !== null && r.supplied !== null);
    const requested = sum(both, 'requested'), supplied = sum(both, 'supplied'), deficit = sum(both, 'deficit');
    return { requested, supplied, deficit, fill: share(supplied, requested), months: both.length, short: both.filter(r => r.deficit > 0).length };
  }

  /** Stacked monthly series, as units or as a share of each month's total */
  function monthStack(months, series, show) {
    if (show !== 'share') return series;
    const totals = months.map((m, i) => series.reduce((a, s) => a + (s.values[i] || 0), 0));
    return series.map(s => ({ label: s.label, color: s.color, values: s.values.map((v, i) => v === null ? null : (totals[i] ? Math.round(1000 * v / totals[i]) / 10 : null)) }));
  }

  // ==================================================================
  // Record-level views (filters apply)
  // ==================================================================
  async function recordFigures(api, stats) {
    try { return stats(await api.service.dashboard(api.filters)); } catch (e) { return []; }
  }

  /**
   * Explore: any indicator, compared by any breakdown, as any chart that suits it.
   * cfg: { key, label, indicators, filters, hints, stats, description }
   */
  function exploreView(cfg) {
    const TYPE_LABELS = { bar: 'Bars', line: 'Line', area: 'Area', pie: 'Pie', donut: 'Donut', scatter: 'Scatter', map: 'Map' };
    return {
      key: cfg.key || 'explore', label: cfg.label || 'Explore', icon: 'explore', group: 'Records',
      description: cfg.description || 'Choose what to measure and what to compare it by. The filters apply.',
      filters: cfg.filters, hints: cfg.hints,
      controls(api) {
        const cat = api.catalog, ctl = api.ctl;
        if (cfg.indicators.indexOf(ctl.indicator) === -1) ctl.indicator = cfg.indicators[0];
        const ind = cat.indicators[ctl.indicator];
        const dims = ind.dims;
        return [
          { key: 'indicator', label: 'Measure', type: 'select', resets: ['by', 'type', 'display', 'sort'],
            options: cfg.indicators.map(k => [k, cat.indicators[k].label]) },
          { key: 'by', label: 'Compare by', type: 'select', resets: ['type', 'display', 'sort'], value: ind.default_by,
            options: dims.map(k => [k, cat.dims[ind.table][k].label]) }
        ];
      },
      async load(api) {
        const ctl = api.ctl, f = api.filters;
        const [d, figures] = await Promise.all([
          api.service.explore({ indicator: ctl.indicator, by: ctl.by }, f),
          recordFigures(api, cfg.stats)
        ]);
        const ind = d.indicator;
        const reasons = X.typeReasons(d); reasons.donut = reasons.pie;
        const types = Object.keys(TYPE_LABELS).filter(t => !reasons[t]);
        if (types.indexOf(ctl.type) === -1) ctl.type = ind.kind === 'scatter' ? 'scatter' : d.time ? 'line' : (types.indexOf('bar') > -1 ? 'bar' : types[0]);
        const pctOk = !ind.ratio && d.series.length === 1 && !d.time && ind.kind !== 'scatter';
        if (!pctOk) ctl.display = 'number';
        const late = [{ key: 'type', label: 'Chart', type: 'seg', options: types.map(t => [t, TYPE_LABELS[t]]) }];
        if (pctOk) late.push({ key: 'display', label: 'Show values as', type: 'seg', options: [['number', 'Number'], ['percent', '% of total']] });
        const sortable = !d.time && ind.kind !== 'scatter' && ctl.type === 'bar';
        if (sortable) late.push({ key: 'sort', label: 'Sort', type: 'seg', value: d.ordinal ? 'natural' : 'value', options: [['value', 'Largest first'], ['natural', d.ordinal ? 'Natural order' : 'A–Z']] });
        late.forEach(c => { if (!c.options.some(([v]) => v === ctl[c.key])) ctl[c.key] = c.value || c.options[0][0]; });

        // Values after % and sort
        const isPct = pctOk && ctl.display === 'percent';
        const total = d.series[0].values.reduce((a, v) => a + (v || 0), 0);
        let order = d.categories.map((c, i) => i);
        if (sortable && ctl.sort === 'value') order.sort((a, b) => (d.series[0].values[b] || 0) - (d.series[0].values[a] || 0));
        if (sortable && ctl.sort === 'natural' && !d.ordinal) order.sort((a, b) => String(d.categories[a]).localeCompare(String(d.categories[b])));
        const catLabel = c => d.time === 'month' ? U.dateLabel(c) : d.time === 'week' ? 'w/c ' + U.dateLabel(c) : c;
        const cats = order.map(i => catLabel(d.categories[i]));
        const series = d.series.map(s => ({
          label: isPct ? s.label + ' (% of total)' : s.label, color: s.color, unit: isPct ? '%' : s.unit,
          values: order.map(i => isPct ? (total ? Math.round(1000 * (s.values[i] || 0) / total) / 10 : null) : s.values[i])
        }));
        const empty = !d.categories.length || d.series.every(s => s.values.every(x => x === null || x === 0));
        const horizontal = ctl.type === 'bar' && !d.time && (cats.length > 6 || cats.some(c => String(c).length > 14));
        const cols = [{ key: 'label', label: d.by_label }].concat(series.map((s, j) => ({ key: 's' + j, label: s.label + (s.unit && s.unit !== '%' && !/\(/.test(s.label) ? ` (${s.unit})` : ''), num: true, unit: s.unit })));
        const rows = cats.map((c, i) => Object.assign({ label: c }, ...series.map((s, j) => ({ ['s' + j]: s.values[i] }))));
        const overall = d.series.map(s => d.overall[s.key] === undefined || ind.kind === 'scatter' ? '' :
          `${ind.ratio ? 'Overall' : 'Total'}${d.series.length > 1 ? ' ' + s.label.toLowerCase() : ''}: <b>${U.esc(C.withUnit(d.overall[s.key], s.unit))}</b>`).filter(Boolean);
        const title = ind.kind === 'scatter' ? ind.label : `${ind.label} by ${d.by_label.toLowerCase()}`;

        return {
          title, subtitle: `${U.esc(ind.description || '')}${overall.length ? ` <span class="ws-dot"></span> ${overall.join(' · ')}` : ''}`,
          source: `${RECORDS_SRC} · ${U.esc(periodOf(f))}`,
          figures, controls: late, empty, table: { cols, rows },
          height: ctl.type === 'map' ? 560 : horizontal ? Math.max(420, cats.length * 38 + 90) : 500,
          notes: ['A reactive screening result is not a confirmed infection.', 'Map locations are approximate.'],
          map: ctl.type === 'map' ? el => facilityMap(el, api, d.categories, d.series[0]) : undefined,
          chart: canvas => C.render(canvas, {
            type: ctl.type, categories: cats, series, unit: series[0].unit,
            valueTitle: isPct ? '% of total' : (ind.axis || ''), categoryTitle: horizontal ? '' : d.by_label, horizontal,
            colorByCategory: ['blood_group', 'product', 'collection', 'component', 'fulfilment', 'donor_type', 'channel'].indexOf(d.by) > -1
          })
        };
      }
    };
  }

  /** Bubbles on hospitals, sized by one measure */
  function facilityMap(el, api, names, s) {
    if (!window.L) { el.innerHTML = U.state('error', 'The map library could not load. Use the Table tab.'); return null; }
    const L = window.L;
    const map = L.map(el, { scrollWheelZoom: false });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' }).addTo(map);
    api.locations().then(geo => {
      const max = Math.max(1, ...s.values.map(x => x || 0)), pts = [];
      names.forEach((name, i) => {
        const loc = geo.facilities[name];
        if (!loc) return;
        pts.push([loc.lat, loc.lng]);
        L.circleMarker([loc.lat, loc.lng], { radius: 6 + 24 * Math.sqrt((s.values[i] || 0) / max), color: '#fff', weight: 2, fillColor: C.COLORS.purple, fillOpacity: 0.78 })
          .bindTooltip(`<b>${U.esc(name)}</b><br>${U.esc(loc.county)} County<br>${U.esc(s.label)}: <b>${U.esc(C.withUnit(s.values[i], s.unit))}</b>`, { direction: 'top', sticky: true })
          .addTo(map);
      });
      const c = geo.blood_centre;
      L.marker([c.lat, c.lng], { icon: L.divIcon({ className: 'map-centre', html: '<span></span>', iconSize: [22, 22] }), interactive: false, keyboard: false }).addTo(map);
      if (pts.length) map.fitBounds(L.latLngBounds(pts.concat([[c.lat, c.lng]])), { padding: [36, 36] }); else map.setView([c.lat, c.lng], 9);
    }).catch(() => { el.innerHTML = U.state('error', 'Facility locations could not be loaded.'); });
    return () => map.remove();
  }

  /** Two-way breakdown as stacked bars or a heatmap. cfg: { key, label, icon, indicator, by, by2, kind, horizontal, filters, stats, title, description } */
  function crossView(cfg) {
    return {
      key: cfg.key, label: cfg.label, icon: cfg.icon || (cfg.kind === 'heatmap' ? 'heat' : 'stack'), group: 'Records',
      description: cfg.description, filters: cfg.filters, hints: cfg.hints,
      controls: cfg.kind === 'heatmap' ? [] : [{ key: 'show', label: 'Show values as', type: 'seg', options: [['units', 'Number'], ['share', '% of each bar']] }],
      async load(api) {
        const [d, figures] = await Promise.all([
          api.service.crosstab({ indicator: cfg.indicator, by: cfg.by, by2: cfg.by2 }, api.filters),
          recordFigures(api, cfg.stats)
        ]);
        const timeLabel = c => d.time === 'month' ? U.dateLabel(c) : d.time === 'week' ? 'w/c ' + U.dateLabel(c) : c;
        const colFmt = c => d.by2 === 'month' ? U.dateLabel(c) : c;
        const rowNames = d.rows.map(timeLabel);
        const empty = !d.rows.length || d.values.flat().every(v => !v);
        const cols = [{ key: 'r', label: d.by_label }].concat(d.cols.map((c, j) => ({ key: 'c' + j, label: colFmt(c), num: true, unit: d.unit })));
        const rows = rowNames.map((r, i) => Object.assign({ r }, ...d.cols.map((c, j) => ({ ['c' + j]: d.values[i][j] }))));
        const base = {
          title: cfg.title, subtitle: U.esc(cfg.subtitle || ''), source: `${RECORDS_SRC} · ${U.esc(periodOf(api.filters))}`,
          figures, empty, table: { cols, rows }
        };
        if (cfg.kind === 'heatmap') {
          return Object.assign(base, { html: C.heatmapHtml({ rows: rowNames, cols: d.cols, values: d.values, unit: d.unit, rowLabel: d.by_label, formatCol: colFmt, label: cfg.title }) });
        }
        const series = monthStack(rowNames, d.cols.map((c, j) => ({ label: colFmt(c), values: d.values.map(r => r[j]) })), api.ctl.show);
        return Object.assign(base, {
          height: cfg.horizontal ? Math.max(420, d.rows.length * 44 + 100) : 500,
          chart: canvas => C.stacked(canvas, {
            categories: rowNames, unit: api.ctl.show === 'share' ? '%' : d.unit, horizontal: cfg.horizontal,
            valueTitle: api.ctl.show === 'share' ? '% of total' : d.indicator.axis, series
          })
        });
      }
    };
  }

  // ==================================================================
  // OVERVIEW (reported figures)
  // ==================================================================
  const RF = () => window.UhaiReported;
  const RF_SRC = 'RBTC Eldoret and KNBTS reports, copied as printed';
  const shortMonth = m => m.replace(/^(\w{3})\w*/, '$1');

  const overview = W.page({
    title: 'Overview', lead: 'Blood collection at RBTC Eldoret and progress towards the national target, from posted reports.',
    views: [
      {
        key: 'collections', label: 'Collections', icon: 'drop', group: 'Reported',
        description: 'Whole blood collected at RBTC Eldoret each month, July 2025 to June 2026.',
        controls: [CHART_TIME],
        async load(api) {
          const R = RF(), rows = R.monthly;
          const best = rows.reduce((a, r) => r.collection > a.collection ? r : a, rows[0]);
          return {
            title: 'Whole blood collected, RBTC Eldoret, July 2025 – June 2026', subtitle: 'Units collected each month', source: RF_SRC,
            figures: [
              { label: 'Collected in 12 months', value: n0(R.monthlyTotal), unit: 'units' },
              { label: 'Monthly average', value: n0(R.monthlyTotal / rows.length), unit: 'units' },
              { label: 'Highest month', value: n0(best.collection), unit: 'units', note: best.month }
            ],
            table: { cols: [{ key: 'month', label: 'Month' }, { key: 'collection', label: 'Collection', num: true }],
              rows: rows.concat([{ month: 'Total', collection: R.monthlyTotal }]), totalLast: true },
            chart: canvas => api.ctl.chart === 'line'
              ? C.line(canvas, { labels: rows.map(r => shortMonth(r.month)), unit: 'units', valueTitle: 'Units', series: [{ name: 'Whole blood collected', values: rows.map(r => r.collection), color: C.COLORS.purple }] })
              : C.bar(canvas, { labels: rows.map(r => shortMonth(r.month)), unit: 'units', valueTitle: 'Units', series: [{ name: 'Whole blood collected', values: rows.map(r => r.collection), color: C.COLORS.purple }] })
          };
        }
      },
      {
        key: 'target', label: 'National target', icon: 'target', group: 'Reported',
        description: 'Whole blood collected in Kenya against the minimum national need.',
        async load() {
          const T = RF().target;
          return {
            title: `Blood collected in Kenya against the minimum national need, ${T.year}`, subtitle: 'Units, whole country', source: 'KNBTS annual report',
            figures: [
              { label: 'Achievement of target', value: pct(T.achievementPct), alert: T.achievementPct < 100 },
              { label: 'Collected', value: n0(T.collected), unit: 'units' },
              { label: 'Minimum need', value: n0(T.need), unit: 'units' },
              { label: 'Gap', value: n0(T.need - T.collected), unit: 'units', alert: true }
            ],
            height: 300,
            table: { cols: [{ key: 'label', label: '' }, { key: 'value', label: 'Units', num: true }],
              rows: [{ label: 'Collected', value: T.collected }, { label: 'Minimum national need', value: T.need }, { label: 'Gap', value: T.need - T.collected }] },
            chart: canvas => C.bar(canvas, { labels: ['Collected', 'Minimum need'], horizontal: true, unit: 'units', valueTitle: 'Units',
              series: [{ name: T.year, values: [T.collected, T.need], color: C.COLORS.purple }] })
          };
        }
      },
      {
        key: 'screening', label: 'Screening', icon: 'pair', group: 'Reported',
        description: 'Donors screened, blood collected and grouped, and components made, by quarter.',
        async load() {
          const R = RF(), Q = R.quarterly, QT = R.quarterlyTotals;
          const series = [['screening', 'Donors screened'], ['collection', 'Blood collected'], ['grouping', 'Blood grouped'], ['components', 'Components made']];
          return {
            title: 'From screening to components, RBTC Eldoret, FY 2024/25', subtitle: 'Units by quarter', source: RF_SRC,
            figures: [
              { label: 'Donors screened', value: n0(QT.screening) }, { label: 'Blood collected', value: n0(QT.collection), unit: 'units' },
              { label: 'Components made', value: n0(QT.components), unit: 'units' }
            ],
            table: { cols: [{ key: 'quarter', label: 'Quarter' }].concat(series.map(([k, l]) => ({ key: k, label: l, num: true }))),
              rows: Q.concat([Object.assign({ quarter: 'Total' }, QT)]), totalLast: true },
            chart: canvas => C.bar(canvas, { labels: Q.map(r => r.quarter), unit: 'units', valueTitle: 'Units',
              series: series.map(([k, l], i) => ({ name: l, values: Q.map(r => r[k]), color: C.CATEGORICAL[i] })) })
          };
        }
      },
      {
        key: 'discards', label: 'Discards', icon: 'trash', group: 'Reported',
        description: 'Units discarded each quarter, and as a share of blood collected.',
        async load() {
          const R = RF(), Q = R.quarterly, QT = R.quarterlyTotals;
          return {
            title: 'Blood discarded, RBTC Eldoret, FY 2024/25', subtitle: 'Bars: % of collection discarded · line: units discarded', source: RF_SRC,
            figures: [
              { label: 'Units discarded', value: n0(QT.discards), alert: true },
              { label: 'Discard rate', value: pct(QT.discardPct), note: `of ${n0(QT.collection)} units collected`, alert: true }
            ],
            table: { cols: [{ key: 'quarter', label: 'Quarter' }, { key: 'collection', label: 'Collection', num: true }, { key: 'discards', label: 'Discards', num: true }, { key: 'discardPct', label: '% of collection', num: true, unit: '%' }],
              rows: Q.concat([{ quarter: 'Total', collection: QT.collection, discards: QT.discards, discardPct: QT.discardPct }]), totalLast: true },
            chart: canvas => C.barLine(canvas, {
              labels: Q.map(r => r.quarter),
              bars: { name: '% of collection discarded', values: Q.map(r => r.discardPct), unit: '%', title: '% of collection' },
              line: { name: 'Units discarded', values: Q.map(r => r.discards), unit: 'units', title: 'Units' }
            })
          };
        }
      },
      {
        key: 'donors', label: 'Donor outcomes', icon: 'people', group: 'Reported',
        description: 'People counselled as interested donors, and whether they went on to donate.',
        async load() {
          const R = RF(), DO = R.donorOutcomes, T = R.donorOutcomeTotals;
          return {
            title: 'Interested donors: donated or not, RBTC Eldoret, FY 2025/26', subtitle: 'People by quarter', source: RF_SRC,
            figures: [
              { label: 'Interested (counselled)', value: n0(T.interested), unit: 'people' },
              { label: 'Donated', value: n0(T.donated), note: `${pct(T.donatedPct)} of interested donors` },
              { label: 'Did not donate', value: n0(T.notDonated), alert: true, note: 'Mostly found not eligible' }
            ],
            table: { cols: [{ key: 'quarter', label: 'Quarter' }, { key: 'interested', label: 'Interested', num: true }, { key: 'donated', label: 'Donated', num: true }, { key: 'notDonated', label: 'Did not donate', num: true }, { key: 'notDonatedPct', label: '% did not donate', num: true, unit: '%' }],
              rows: DO.concat([Object.assign({ quarter: 'Total' }, T)]), totalLast: true },
            chart: canvas => C.stacked(canvas, { categories: DO.map(r => r.quarter), unit: 'people', valueTitle: 'People',
              series: [{ label: 'Donated', values: DO.map(r => r.donated), color: C.COLORS.purple }, { label: 'Did not donate', values: DO.map(r => r.notDonated), color: C.COLORS.pink }] })
          };
        }
      },
      {
        key: 'quarterly', label: 'Quarterly report', icon: 'report', group: 'Reported',
        description: 'Collection, donor counselling and outreach activity by quarter.',
        async load() {
          const R = RF(), Q = R.quarterlyReport, T = R.quarterlyReportTotals;
          const cols = [['collection', 'Whole blood collection'], ['counselling', 'Donor counselling & education'], ['cme', 'Continuous medical education'],
            ['sessions', 'Session recruitment'], ['apheretic', 'Apheretic components'], ['postDonation', 'Post donation care']];
          return {
            title: 'Collection, counselling and outreach, RBTC Eldoret, FY 2025/26', subtitle: 'By quarter', source: RF_SRC,
            figures: [{ label: 'Whole blood collected', value: n0(T.collection), unit: 'units' }, { label: 'Donors counselled', value: n0(T.counselling) }, { label: 'Apheretic components', value: n0(T.apheretic) }],
            table: { cols: [{ key: 'quarter', label: 'Quarter' }].concat(cols.map(([k, l]) => ({ key: k, label: l, num: true }))), rows: Q.concat([Object.assign({ quarter: 'Total' }, T)]), totalLast: true },
            chart: canvas => C.bar(canvas, { labels: Q.map(r => r.quarter), unit: 'units', valueTitle: 'Units',
              series: [{ name: 'Whole blood collection', values: Q.map(r => r.collection), color: C.COLORS.purple }, { name: 'Donor counselling & education', values: Q.map(r => r.counselling), color: C.CATEGORICAL[2] }] })
          };
        }
      }
    ]
  });

  // ==================================================================
  // SOURCING
  // ==================================================================
  const sourcingStats = d => {
    const k = d.sourcing.kpis;
    return [
      { label: 'Donations', value: n0(k.donations), note: `${U.dateLabel(k.first_date)} – ${U.dateLabel(k.last_date)}` },
      { label: 'Blood collected', value: n1(k.volume_l), unit: 'litres' },
      { label: 'Voluntary donors', value: pct(k.voluntary_pct), note: 'The rest are family or replacement donors' }
    ];
  };
  const SRC_FILTERS = ['date', 'blood_group', 'product', 'donor_type'];

  const sourcing = W.page({
    title: 'Sourcing', lead: 'Blood donations: how much was collected, from whom, and which products.',
    views: [
      {
        key: 'donor-type', label: 'Donor type', icon: 'people', group: 'Monthly reports',
        description: 'Blood bank donations each month by voluntary or replacement donor. Replacement donors give blood for a named patient, usually family.',
        async controls() {
          const R = await reports();
          const donated = R.products.filter(p => R.blood_bank.rows.some(r => r.product === p.key && ((r.voluntary || 0) + (r.replacement || 0)) > 0));
          return [{ key: 'product', label: 'Blood product', type: 'select', options: donated.map(p => [p.key, p.label]) }, SHOW_AS];
        },
        async load(api) {
          const R = await reports(), ctl = api.ctl;
          const rows = R.blood_bank.rows.filter(r => r.product === ctl.product);
          const vol = sum(rows, 'voluntary'), rep = sum(rows, 'replacement'), all = (vol || 0) + (rep || 0);
          const months = rows.map(r => mLabel(r.month));
          const series = monthStack(months, [
            { label: 'Voluntary', values: rows.map(r => r.voluntary), color: C.COLORS.purple },
            { label: 'Replacement', values: rows.map(r => r.replacement), color: C.COLORS.pink }
          ], ctl.show);
          return {
            title: `${productLabel(R, ctl.product)} donations by donor type, ${spanOf(rows)}`, subtitle: 'Eldoret blood bank', source: REDCAP_SRC(R),
            figures: [
              { label: 'Donations', value: n0(all), unit: 'units' },
              { label: 'Voluntary donors', value: pct(share(vol, all)), note: `${n0(vol)} units`, alert: share(vol, all) < 50 },
              { label: 'Replacement donors', value: pct(share(rep, all)), note: `${n0(rep)} units` }
            ],
            notes: R.blood_bank.notes,
            table: { cols: [{ key: 'label', label: 'Month' }, { key: 'voluntary', label: 'Voluntary', num: true }, { key: 'replacement', label: 'Replacement', num: true }],
              rows: rows.map(r => Object.assign({ label: mLabel(r.month) }, r)).concat([{ label: 'Total', voluntary: vol, replacement: rep }]), totalLast: true },
            chart: canvas => C.stacked(canvas, { categories: months, unit: ctl.show === 'share' ? '%' : 'units', valueTitle: ctl.show === 'share' ? '% of month' : 'Units', series })
          };
        }
      },
      {
        key: 'products', label: 'By product', icon: 'stack', group: 'Monthly reports',
        description: 'Blood bank donations each month, voluntary plus replacement, for every product.',
        controls: [SHOW_AS],
        async load(api) {
          const R = await reports(), B = R.blood_bank.rows;
          const used = R.products.filter(p => B.some(r => r.product === p.key && ((r.voluntary || 0) + (r.replacement || 0)) > 0));
          const months = [...new Set(B.map(r => r.month))].sort();
          const val = (m, p) => { const r = B.find(x => x.month === m && x.product === p); return r && (r.voluntary !== null || r.replacement !== null) ? (r.voluntary || 0) + (r.replacement || 0) : null; };
          const series = monthStack(months, used.map(p => ({ label: p.label, color: productColor(R, p.key), values: months.map(m => val(m, p.key)) })), api.ctl.show);
          const totals = used.map(p => ({ p, t: months.reduce((a, m) => a + (val(m, p.key) || 0), 0) }));
          return {
            title: `Donations by blood product, ${spanOf(B)}`, subtitle: 'Eldoret blood bank, voluntary plus replacement', source: REDCAP_SRC(R),
            figures: totals.slice(0, 4).map(x => ({ label: x.p.label, value: n0(x.t), unit: 'units' })),
            notes: R.blood_bank.notes,
            table: { cols: [{ key: 'label', label: 'Month' }].concat(used.map(p => ({ key: p.key, label: p.label, num: true }))),
              rows: months.map(m => Object.assign({ label: mLabel(m) }, ...used.map(p => ({ [p.key]: val(m, p.key) })))) },
            chart: canvas => C.stacked(canvas, { categories: months.map(mLabel), unit: api.ctl.show === 'share' ? '%' : 'units', valueTitle: api.ctl.show === 'share' ? '% of month' : 'Units', series })
          };
        }
      },
      exploreView({ indicators: ['donations', 'volume_donated', 'voluntary_share'], filters: SRC_FILTERS, stats: sourcingStats }),
      crossView({ key: 'month-product', label: 'Month × product', indicator: 'donations', by: 'month', by2: 'collection', filters: SRC_FILTERS, stats: sourcingStats,
        title: 'Donations by month and blood product', subtitle: 'Packed red cells, whole blood, plasma and platelets', description: 'Donations each month, split by the product collected.' }),
      crossView({ key: 'weekday', label: 'Day of week', kind: 'heatmap', indicator: 'donations', by: 'weekday', by2: 'month', filters: SRC_FILTERS, stats: sourcingStats,
        title: 'Donations by day of the week and month', subtitle: 'Darker cells mean more donations', description: 'Which days of the week bring the most donors.' })
    ]
  });

  // ==================================================================
  // PROCESSING
  // ==================================================================
  const processingStats = d => {
    const k = d.processing.kpis;
    return [
      { label: 'Units received', value: n0(k.units_received), note: `${n1(k.volume_processed_l)} litres processed` },
      { label: 'Components produced', value: n0(k.components_total) },
      { label: 'Reactive screens', value: pct(k.reactive_pct), note: `${n0(k.reactive)} units · not confirmed infections`, alert: true },
      { label: 'Units discarded', value: pct(k.discard_pct), note: `${n0(k.discarded)} units`, alert: true }
    ];
  };
  const PROC_FILTERS = ['date', 'blood_group', 'channel'];

  const processing = W.page({
    title: 'Processing', lead: 'Testing and preparing donated blood: screening, components and discards.',
    views: [
      {
        key: 'discards', label: 'Discards', icon: 'trash', group: 'Monthly reports',
        description: 'Units discarded each month by product, at the Eldoret blood bank or at MTRH.',
        controls: [{ key: 'where', label: 'Where', type: 'seg', options: [['bank', 'Blood bank'], ['mtrh', 'MTRH']] }],
        async load(api) {
          const R = await reports();
          const rows = api.ctl.where === 'mtrh' ? R.mtrh.rows : R.blood_bank.rows;
          const where = api.ctl.where === 'mtrh' ? 'MTRH Blood Transfusion Unit' : 'Eldoret blood bank';
          const months = [...new Set(rows.map(r => r.month))].sort();
          const used = R.products.filter(p => rows.some(r => r.product === p.key && r.discarded > 0));
          const val = (m, p) => { const r = rows.find(x => x.month === m && x.product === p); return r ? r.discarded : null; };
          const disc = sum(rows, 'discarded'), supplied = sum(rows, 'supplied');
          return {
            title: `Units discarded, ${where}, ${spanOf(rows)}`, subtitle: 'By month and product', source: REDCAP_SRC(R),
            figures: [
              { label: 'Units discarded', value: n0(disc), alert: true },
              { label: 'Discard rate', value: pct(share(disc, supplied)), note: api.ctl.where === 'mtrh' ? 'of units MTRH received' : 'of units supplied to hospitals' }
            ].concat(used.slice(0, 2).map(p => ({ label: p.label, value: n0(sum(rows.filter(r => r.product === p.key), 'discarded')), unit: 'units' }))),
            notes: api.ctl.where === 'mtrh' ? R.mtrh.notes : R.blood_bank.notes,
            table: { cols: [{ key: 'label', label: 'Month' }].concat(used.map(p => ({ key: p.key, label: p.label, num: true }))),
              rows: months.map(m => Object.assign({ label: mLabel(m) }, ...used.map(p => ({ [p.key]: val(m, p.key) })))) },
            chart: canvas => C.stacked(canvas, { categories: months.map(mLabel), unit: 'units', valueTitle: 'Units',
              series: used.map(p => ({ label: p.label, color: productColor(R, p.key), values: months.map(m => val(m, p.key)) })) })
          };
        }
      },
      exploreView({ indicators: ['units_received', 'components', 'reactive_share', 'discard_share'], filters: PROC_FILTERS, stats: processingStats }),
      {
        key: 'funnel', label: 'Usable units', icon: 'funnel', group: 'Records', filters: PROC_FILTERS,
        description: 'How many donated units pass screening and are kept for use.',
        async load(api) {
          const d = await api.service.dashboard(api.filters), k = d.processing.kpis;
          const steps = [
            { label: 'Received', value: k.units_received },
            { label: 'Passed screening', value: k.passed_screening },
            { label: 'Kept for use', value: k.units_received - k.discarded }
          ];
          return {
            title: 'From donated unit to usable unit', subtitle: 'Units at each step', source: `${RECORDS_SRC} · ${U.esc(periodOf(api.filters))}`,
            figures: processingStats(d), empty: !k.units_received, height: 380,
            table: { cols: [{ key: 'label', label: 'Step' }, { key: 'value', label: 'Units', num: true }], rows: steps },
            chart: canvas => C.funnel(canvas, { steps, unit: 'units' })
          };
        }
      },
      crossView({ key: 'channel', label: 'Discards by channel', icon: 'hbar', indicator: 'units_received', by: 'channel', by2: 'discard_reason', horizontal: true, filters: PROC_FILTERS, stats: processingStats,
        title: 'Units kept or discarded, by collection channel', subtitle: 'In-house and mobile drives, by discard reason', description: 'Whether units from in-house or mobile collection were kept or discarded, and why.' })
    ]
  });

  // ==================================================================
  // DISTRIBUTION — ordered, supplied, deficit
  // ==================================================================
  const distributionStats = d => {
    const k = d.distributions.kpis;
    return [
      { label: 'Units sent to hospitals', value: n0(k.units), note: `${n1(k.volume_l)} litres` },
      { label: 'Hospital orders', value: n0(k.orders) },
      { label: 'Hospitals served', value: n0(k.facilities) },
      { label: 'Returned unused', value: pct(k.returned_pct), alert: k.returned_pct > 10 }
    ];
  };
  const DIST_FILTERS = ['date', 'product', 'facility'];

  const distribution = W.page({
    title: 'Distribution', lead: 'What each hospital ordered from the blood bank, what it was supplied, and the deficit.',
    views: [
      {
        key: 'orders', label: 'Ordered vs supplied', icon: 'scale', group: 'Monthly reports',
        description: 'Units a hospital ordered from the Eldoret blood bank each month, units supplied, and the deficit (ordered − supplied).',
        async controls() {
          const R = await reports();
          return [
            { key: 'fac', label: 'Hospital', type: 'seg', options: HOSPITALS },
            { key: 'product', label: 'Blood product', type: 'select', options: R.products.map(p => [p.key, p.label]) },
            { key: 'mode', label: 'Chart', type: 'seg', options: [['stack', 'Supplied + deficit'], ['pair', 'Side by side']] }
          ];
        },
        async load(api) {
          const R = await reports(), ctl = api.ctl;
          const rows = orderRows(R, ctl.fac, ctl.product), t = orderTotals(rows);
          const fac = HOSPITALS.find(h => h[0] === ctl.fac)[1], prod = productLabel(R, ctl.product);
          const months = rows.map(r => mLabel(r.month));
          const notes = ctl.fac === 'other' ? ['Other hospitals = the blood bank total minus MTRH’s own report. A month is blank where MTRH reports more than the blood bank total.'] : [];
          return {
            title: `${prod} ordered and supplied, ${fac}, ${spanOf(rows)}`,
            subtitle: 'Units per month. Deficit = ordered − supplied', source: `${REDCAP_SRC(R)} · ${HOSPITAL_SRC[ctl.fac]}`,
            figures: [
              { label: 'Ordered', value: n0(t.requested), unit: 'units' },
              { label: 'Supplied', value: n0(t.supplied), unit: 'units' },
              { label: 'Deficit', value: n0(t.deficit), unit: 'units', alert: t.deficit > 0, note: `Short in ${t.short} of ${t.months} months` },
              { label: 'Orders met', value: pct(t.fill), alert: t.fill !== null && t.fill < 95 }
            ],
            notes: notes.concat(R.blood_bank.notes, R.mtrh.notes), empty: !t.requested,
            table: {
              cols: [{ key: 'label', label: 'Month' }, { key: 'requested', label: 'Ordered', num: true }, { key: 'supplied', label: 'Supplied', num: true },
                { key: 'deficit', label: 'Deficit', num: true }, { key: 'fill', label: '% met', num: true, unit: '%' }],
              rows: rows.map(r => Object.assign({ label: mLabel(r.month), fill: share(r.supplied, r.requested) }, r))
                .concat([{ label: 'Total', requested: t.requested, supplied: t.supplied, deficit: t.deficit, fill: t.fill }]), totalLast: true
            },
            chart: canvas => ctl.mode === 'pair'
              ? C.bar(canvas, { labels: months, unit: 'units', valueTitle: 'Units', series: [
                { name: 'Ordered', values: rows.map(r => r.requested), color: '#A39AA6' },
                { name: 'Supplied', values: rows.map(r => r.supplied), color: C.COLORS.purple },
                { name: 'Deficit', values: rows.map(r => r.deficit), color: C.COLORS.pink }] })
              : C.stacked(canvas, { categories: months, unit: 'units', valueTitle: 'Units', series: [
                { label: 'Supplied', values: rows.map(r => r.supplied), color: C.COLORS.purple },
                { label: 'Deficit', values: rows.map(r => r.deficit), color: C.COLORS.pink }] })
          };
        }
      },
      {
        key: 'deficit', label: 'Deficit by hospital', icon: 'hospital', group: 'Monthly reports',
        description: 'For each blood product, the units MTRH and the other hospitals ordered but were not supplied.',
        controls: [{ key: 'measure', label: 'Show', type: 'seg', options: [['deficit', 'Deficit (units)'], ['fill', '% of orders met']] }],
        async load(api) {
          const R = await reports();
          const matrix = [];
          R.products.forEach(p => HOSPITALS.forEach(([fk, fl]) => {
            const t = orderTotals(orderRows(R, fk, p.key));
            if (t.requested) matrix.push({ product: p.label, pkey: p.key, fac: fl, fk, requested: t.requested, supplied: t.supplied, deficit: t.deficit, fill: t.fill });
          }));
          const fill = api.ctl.measure === 'fill';
          const prods = R.products.filter(p => matrix.some(m => m.pkey === p.key && m.fk !== 'all'));
          const all = matrix.filter(m => m.fk === 'all');
          const worst = all.slice().sort((a, b) => (b.deficit || 0) - (a.deficit || 0))[0] || {};
          return {
            title: `${fill ? 'Share of orders met' : 'Units ordered but not supplied'}, by hospital and product, ${spanOf(R.blood_bank.rows)}`,
            subtitle: 'MTRH from its own report; other hospitals = blood bank total minus MTRH', source: REDCAP_SRC(R),
            figures: [
              { label: 'Deficit, all products', value: n0(sum(all, 'deficit')), unit: 'units', alert: true },
              { label: 'Largest deficit', value: n0(worst.deficit), unit: 'units', note: worst.product || '' },
              { label: 'MTRH deficit', value: n0(sum(matrix.filter(m => m.fk === 'mtrh'), 'deficit')), unit: 'units' }
            ],
            notes: R.blood_bank.notes.concat(R.mtrh.notes),
            height: Math.max(380, prods.length * 70 + 100),
            table: {
              cols: [{ key: 'fac', label: 'Hospital' }, { key: 'product', label: 'Product' }, { key: 'requested', label: 'Ordered', num: true },
                { key: 'supplied', label: 'Supplied', num: true }, { key: 'deficit', label: 'Deficit', num: true }, { key: 'fill', label: '% met', num: true, unit: '%' }],
              rows: matrix
            },
            chart: canvas => C.bar(canvas, {
              labels: prods.map(p => p.label), horizontal: true, unit: fill ? '%' : 'units', valueTitle: fill ? '% of orders met' : 'Units not supplied',
              series: [['mtrh', 'MTRH'], ['other', 'Other hospitals']].map(([fk, name], i) => ({
                name, color: [C.COLORS.purple, C.COLORS.pink][i],
                values: prods.map(p => { const m = matrix.find(x => x.pkey === p.key && x.fk === fk); return m ? (fill ? Math.round(m.fill * 10) / 10 : m.deficit) : null; })
              }))
            })
          };
        }
      },
      exploreView({ indicators: ['units_distributed', 'orders', 'mean_turnaround', 'facility_returns'], filters: DIST_FILTERS, stats: distributionStats }),
      crossView({ key: 'month-product', label: 'Month × product', indicator: 'units_distributed', by: 'month', by2: 'product', filters: DIST_FILTERS, stats: distributionStats,
        title: 'Units sent to hospitals by month and product', subtitle: 'Monthly deliveries', description: 'Deliveries each month, split by blood product.' }),
      crossView({ key: 'outcome', label: 'Delivery outcome', icon: 'hbar', indicator: 'units_distributed', by: 'facility', by2: 'status', horizontal: true, filters: DIST_FILTERS, stats: distributionStats,
        title: 'What happened to delivered units, by hospital', subtitle: 'Transfused, kept in stock or returned unused', description: 'For each hospital, whether delivered units were transfused, kept or returned.' })
    ]
  });

  // ==================================================================
  // TRANSFUSIONS — what each patient's order asked for, and what arrived
  // ==================================================================
  const transfusionStats = d => {
    const k = d.transfusions.kpis;
    return [
      { label: 'Requests', value: n0(k.requests), note: `${pct(k.paediatric_pct)} for children under 18` },
      { label: 'Units requested', value: n0(k.units_requested), note: `${n1(k.units_given)} given` },
      { label: 'Fulfilment rate', value: pct(k.fulfilment_pct), alert: k.fulfilment_pct < 80 },
      { label: 'Unmet units', value: n1(k.units_short), alert: true }
    ];
  };
  const TX_FILTERS = ['date', 'blood_group', 'product'];
  const patientSpan = P => `${mLabel(P.first_month)} – ${mLabel(P.last_month)}`;
  const PATIENT_NOTES = P => ['Red cells are ordered in millilitres and platelets in units, so they are never added together.',
    'Only totals are shown. No patient can be identified from this page.'].concat(P.notes);

  const transfusions = W.page({
    title: 'Transfusions', lead: 'What was ordered for each patient, what was received, the deficit, and how long it took.',
    views: [
      {
        key: 'orders', label: 'Ordered vs received', icon: 'scale', group: 'Patient orders',
        description: 'Paediatric cancer patients at MTRH: the amount ordered for each patient and the amount received, month by month. Deficit = ordered − received, order by order.',
        controls: [{ key: 'product', label: 'Blood product', type: 'seg', options: [['prbc', 'Red cells (ml)'], ['platelets', 'Platelets (units)']] }],
        async load(api) {
          const R = await reports(), P = R.patients, k = api.ctl.product;
          const p = P.by_product.find(x => x.product === k) || {};
          const unit = k === 'prbc' ? 'ml' : 'units';
          const months = P.by_month;
          return {
            title: `${productLabel(R, k)} ordered and received for paediatric cancer patients at MTRH, ${patientSpan(P)}`,
            subtitle: `${unit === 'ml' ? 'Millilitres' : 'Units'} per month, for orders where both amounts are recorded`, source: REDCAP_SRC(R),
            figures: [
              { label: 'Ordered', value: n0(p.ordered), unit },
              { label: 'Received', value: n0(p.received), unit },
              { label: 'Not received', value: n0(p.deficit), unit, alert: p.deficit > 0, note: `${n0(p.short_orders)} of ${n0(p.orders_with_amounts)} orders got less than ordered` },
              { label: 'Received within 24 h', value: pct(share(p.within24, p.orders)), alert: true, note: `${n0(p.within24)} of ${n0(p.orders)} orders` }
            ],
            notes: PATIENT_NOTES(P),
            table: {
              cols: [{ key: 'label', label: 'Month' }, { key: k, label: 'Orders', num: true }, { key: k + '_ordered', label: `Ordered (${unit})`, num: true },
                { key: k + '_received', label: `Received (${unit})`, num: true }, { key: k + '_short', label: `Not received (${unit})`, num: true }],
              rows: months.map(m => Object.assign({ label: mLabel(m.month) }, m))
                .concat([{ label: 'Total', [k]: sum(months, k), [k + '_ordered']: sum(months, k + '_ordered'), [k + '_received']: sum(months, k + '_received'), [k + '_short']: sum(months, k + '_short') }]),
              totalLast: true
            },
            chart: canvas => C.bar(canvas, { labels: months.map(m => mLabel(m.month)), unit, valueTitle: unit === 'ml' ? 'Millilitres' : 'Units', series: [
              { name: 'Ordered', values: months.map(m => m[k + '_ordered']), color: '#A39AA6' },
              { name: 'Received', values: months.map(m => m[k + '_received']), color: C.COLORS.purple },
              { name: 'Not received', values: months.map(m => m[k + '_short']), color: C.COLORS.pink }] })
          };
        }
      },
      {
        key: 'wait', label: 'Waiting time', icon: 'clock', group: 'Patient orders',
        description: 'Days from a patient’s order to receiving the blood.',
        async load() {
          const R = await reports(), P = R.patients;
          return {
            title: `Days from order to receipt, paediatric cancer patients at MTRH, ${patientSpan(P)}`, subtitle: `Number of orders (${n0(P.receipt.with_days)} with both dates)`, source: REDCAP_SRC(R),
            figures: [
              { label: 'Received within 24 h', value: pct(share(P.receipt.within24, P.orders)), alert: true, note: `${n0(P.receipt.within24)} of ${n0(P.orders)} orders` },
              { label: 'Typical wait', value: n0(P.receipt.median_days), unit: P.receipt.median_days === 1 ? 'day' : 'days', note: 'Median' },
              { label: 'Longest wait', value: n0(P.receipt.max_days), unit: 'days' },
              { label: 'Not received', value: n0(P.receipt.not_received), unit: 'orders' }
            ],
            notes: PATIENT_NOTES(P),
            table: { cols: [{ key: 'label', label: 'Waiting time' }, { key: 'count', label: 'Orders', num: true }], rows: P.wait },
            chart: canvas => C.bar(canvas, { labels: P.wait.map(w => w.label), unit: 'orders', integer: true, valueTitle: 'Orders', series: [{ name: 'Orders', values: P.wait.map(w => w.count), color: C.COLORS.purple }] })
          };
        }
      },
      {
        key: 'products', label: 'By product', icon: 'pair', group: 'Patient orders',
        description: 'For each product: orders, how many got less than ordered, and how many arrived within 24 hours.',
        async load() {
          const R = await reports(), P = R.patients, rows = P.by_product.map(p => Object.assign({ label: productLabel(R, p.product) }, p));
          return {
            title: `Patient orders by blood product, ${patientSpan(P)}`, subtitle: 'Number of orders', source: REDCAP_SRC(R),
            figures: rows.slice(0, 3).map(r => ({ label: r.label, value: n0(r.orders), unit: 'orders', note: `${n0(r.short_orders)} short · ${n0(r.deficit)} ${r.unit} not received` })),
            notes: PATIENT_NOTES(P), height: Math.max(320, rows.length * 90 + 90),
            table: { cols: [{ key: 'label', label: 'Product' }, { key: 'orders', label: 'Orders', num: true }, { key: 'unit', label: 'Unit' },
              { key: 'ordered', label: 'Ordered', num: true }, { key: 'received', label: 'Received', num: true }, { key: 'deficit', label: 'Not received', num: true },
              { key: 'short_orders', label: 'Orders short', num: true }, { key: 'within24', label: 'Within 24 h', num: true }, { key: 'median_days', label: 'Median wait (days)', num: true }], rows },
            chart: canvas => C.bar(canvas, { labels: rows.map(r => r.label), horizontal: true, integer: true, unit: 'orders', valueTitle: 'Orders', series: [
              { name: 'Orders', values: rows.map(r => r.orders), color: '#A39AA6' },
              { name: 'Got less than ordered', values: rows.map(r => r.short_orders), color: C.COLORS.pink },
              { name: 'Arrived within 24 h', values: rows.map(r => r.within24), color: C.COLORS.purple }] })
          };
        }
      },
      {
        key: 'reasons', label: 'Reasons', icon: 'reason', group: 'Patient orders',
        description: 'Why blood was ordered, and the clinical signs recorded. An order can have more than one.',
        controls: [{ key: 'what', label: 'Show', type: 'seg', options: [['indications', 'Reason for ordering'], ['signs', 'Clinical signs']] }],
        async load(api) {
          const R = await reports(), P = R.patients, list = P[api.ctl.what];
          const what = api.ctl.what === 'signs' ? 'Clinical signs recorded on orders' : 'Reasons for ordering blood';
          return {
            title: `${what}, ${patientSpan(P)}`, subtitle: 'Number of orders', source: REDCAP_SRC(R),
            figures: list.slice(0, 3).map(x => ({ label: x.label, value: n0(x.count), unit: 'orders', note: `${pct(share(x.count, P.orders))} of orders` })),
            notes: PATIENT_NOTES(P), height: Math.max(320, list.length * 46 + 90),
            table: { cols: [{ key: 'label', label: api.ctl.what === 'signs' ? 'Sign' : 'Reason' }, { key: 'count', label: 'Orders', num: true }], rows: list },
            chart: canvas => C.bar(canvas, { labels: list.map(x => x.label), horizontal: true, integer: true, unit: 'orders', valueTitle: 'Orders', series: [{ name: 'Orders', values: list.map(x => x.count), color: C.COLORS.purple }] })
          };
        }
      },
      {
        key: 'patients', label: 'Patients', icon: 'people', group: 'Patient orders',
        description: 'The paediatric cancer patients in the study. Groups with fewer than 5 patients are combined as Other.',
        controls: [
          { key: 'what', label: 'Group by', type: 'seg', options: [['diagnoses', 'Diagnosis'], ['blood_groups', 'Blood group'], ['sex', 'Sex']] },
          { key: 'chart', label: 'Chart', type: 'seg', options: [['bar', 'Bars'], ['donut', 'Donut']] }
        ],
        async load(api) {
          const R = await reports(), P = R.patients, list = P[api.ctl.what];
          const by = { diagnoses: 'cancer diagnosis', blood_groups: 'blood group', sex: 'sex' }[api.ctl.what];
          return {
            title: `Paediatric cancer patients at MTRH by ${by}`, subtitle: `${n0(P.patients)} patients`, source: REDCAP_SRC(R),
            figures: [{ label: 'Patients', value: n0(P.patients) }, { label: 'Transfusion orders', value: n0(P.orders) },
              { label: 'Median haemoglobin', value: U.num(P.hb_median, 1), unit: 'g/dL', note: 'When blood was ordered' }],
            notes: PATIENT_NOTES(P), height: api.ctl.chart === 'donut' ? 440 : Math.max(320, list.length * 50 + 90),
            table: { cols: [{ key: 'label', label: by[0].toUpperCase() + by.slice(1) }, { key: 'count', label: 'Patients', num: true }], rows: list },
            chart: canvas => C.render(canvas, { type: api.ctl.chart === 'donut' ? 'donut' : 'bar', categories: list.map(x => x.label), horizontal: api.ctl.chart !== 'donut',
              unit: 'patients', valueTitle: 'Patients', integer: true, series: [{ label: 'Patients', values: list.map(x => x.count), unit: 'patients' }], colorByCategory: api.ctl.chart === 'donut' })
          };
        }
      },
      exploreView({ indicators: ['units_requested_given', 'requests', 'fulfilment_rate', 'mean_hb', 'reason_hb_fulfilment'], filters: TX_FILTERS, stats: transfusionStats }),
      crossView({ key: 'fulfilment', label: 'Fulfilment', indicator: 'requests', by: 'month', by2: 'fulfilment', filters: TX_FILTERS, stats: transfusionStats,
        title: 'Requests by month and fulfilment', subtitle: 'Fulfilled, partly fulfilled and unfulfilled', description: 'How many requests were met in full, in part or not at all, each month.' }),
      crossView({ key: 'heat', label: 'Reason × group', kind: 'heatmap', indicator: 'fulfilment_rate', by: 'reason', by2: 'blood_group', filters: TX_FILTERS, stats: transfusionStats,
        title: 'Fulfilment rate by reason and blood group', subtitle: 'Lighter cells show where demand is least met', description: 'Where patient demand is least met, by reason and blood group.' })
    ]
  });

  // ==================================================================
  // MAP
  // ==================================================================
  const MAP_FILTERS = ['date', 'blood_group', 'facility'];
  const MAP_HINTS = { blood_group: 'donor areas', facility: 'hospitals' };

  function mapView(key, label, iconKey, description) {
    return {
      key, label, icon: iconKey, group: 'Layers', description, filters: MAP_FILTERS, hints: MAP_HINTS,
      async load(api) {
        const [geo, locs] = await Promise.all([api.service.geo(api.filters), api.locations()]);
        const bank = locs.blood_centre;
        let items, title, unit, color = C.COLORS.purple, note, cols, popup, posOf, rows;
        if (key === 'hospitals') {
          items = geo.hospitals.filter(h => locs.facilities[h.label]);
          posOf = h => locs.facilities[h.label];
          title = 'Units sent to each hospital'; unit = 'units';
          note = 'Hospital deliveries do not record blood group. Locations are approximate.';
          cols = [{ key: 'label', label: 'Hospital' }, { key: 'county', label: 'County' }, { key: 'value', label: 'Units requested', num: true },
            { key: 'delivered', label: 'Units fulfilled', num: true }, { key: 'transfused', label: 'Transfused', num: true }, { key: 'returned', label: 'Returned unused', num: true }];
          rows = items.map(h => Object.assign({ county: locs.facilities[h.label].county }, h));
          popup = h => `<p class="pop-title">${U.esc(h.label)}</p><p class="pop-sub">${U.esc(locs.facilities[h.label].county)} County</p>
            <table class="pop-table"><tr><th>Units requested</th><td>${n0(h.value)}</td></tr><tr><th>Units fulfilled</th><td>${n0(h.delivered)}</td></tr>
            <tr><th>Transfused</th><td>${n0(h.transfused)}</td></tr><tr><th>Returned unused</th><td>${n0(h.returned)}</td></tr></table>`;
        } else if (key === 'counties') {
          const by = {};
          geo.hospitals.filter(h => locs.facilities[h.label]).forEach(h => {
            const c = locs.facilities[h.label].county;
            const e = by[c] || (by[c] = { label: c, value: 0, hospitals: 0, transfused: 0 });
            e.value += h.value; e.hospitals++; e.transfused += h.transfused;
          });
          items = Object.values(by).filter(r => locs.counties[r.label]).sort((a, b) => b.value - a.value);
          posOf = r => locs.counties[r.label];
          title = 'Units received by county'; unit = 'units';
          note = 'Counties served from Eldoret. Circles sit at approximate county centres.';
          cols = [{ key: 'label', label: 'County' }, { key: 'hospitals', label: 'Hospitals', num: true }, { key: 'value', label: 'Units received', num: true }, { key: 'transfused', label: 'Transfused', num: true }];
          rows = items;
          popup = r => `<p class="pop-title">${U.esc(r.label)} County</p><table class="pop-table"><tr><th>Units received</th><td>${n0(r.value)}</td></tr>
            <tr><th>Hospitals</th><td>${n0(r.hospitals)}</td></tr><tr><th>Transfused</th><td>${n0(r.transfused)}</td></tr></table>`;
        } else {
          color = '#5A47B5';
          items = geo.donor_areas.filter(a => locs.sub_counties[a.label]);
          posOf = a => locs.sub_counties[a.label];
          title = 'Donations by sub-county'; unit = 'donations';
          note = 'Donor areas are estimated, as donor locations are not recorded.';
          cols = [{ key: 'label', label: 'Sub-county' }, { key: 'value', label: 'Donations', num: true }, { key: 'voluntary_pct', label: 'Voluntary donors', num: true, unit: '%' }];
          rows = items.slice().sort((a, b) => b.value - a.value);
          popup = a => `<p class="pop-title">${U.esc(a.label)}</p><p class="pop-sub">Uasin Gishu sub-county</p><table class="pop-table">
            <tr><th>Donations</th><td>${n0(a.value)}</td></tr><tr><th>Voluntary donors</th><td>${pct(a.voluntary_pct)}</td></tr></table>`;
        }
        const maxVal = Math.max(1, ...items.map(x => x.value));
        const counties = new Set(geo.hospitals.filter(h => locs.facilities[h.label]).map(h => locs.facilities[h.label].county));
        return {
          title: `${title}, ${periodOf(api.filters)}`, subtitle: 'Circle size shows the amount. Click a circle for details.', source: `${RECORDS_SRC}`,
          figures: [
            { label: 'Hospitals receiving blood', value: n0(geo.hospitals.length) },
            { label: 'Units sent to hospitals', value: n0(geo.hospitals.reduce((a, h) => a + h.value, 0)) },
            { label: 'Counties served', value: n0(counties.size) },
            { label: 'Donations', value: n0(geo.donor_areas.reduce((a, x) => a + x.value, 0)), note: 'Across Uasin Gishu sub-counties' }
          ],
          notes: [note], empty: !items.length, height: 600, table: { cols, rows },
          map: el => {
            if (!window.L) { el.innerHTML = U.state('error', 'The map library could not load. Use the Table tab.'); return null; }
            const L = window.L;
            const map = L.map(el, { scrollWheelZoom: false });
            L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
            const pts = [];
            items.forEach(x => {
              const loc = posOf(x);
              pts.push([loc.lat, loc.lng]);
              L.circleMarker([loc.lat, loc.lng], { radius: 7 + 24 * Math.sqrt(x.value / maxVal), color: '#fff', weight: 2, fillColor: color, fillOpacity: 0.75 })
                .bindTooltip(U.esc(x.label), { direction: 'top' }).bindPopup(popup(x)).addTo(map);
            });
            if (key !== 'donors') L.marker([bank.lat, bank.lng], { icon: L.divIcon({ className: 'map-centre', html: '<span></span>', iconSize: [22, 22] }), interactive: false, keyboard: false }).addTo(map);
            const legend = L.control({ position: 'bottomleft' });
            legend.onAdd = () => {
              const div = L.DomUtil.create('div', 'legend-wrap');
              const sizes = [maxVal, maxVal / 4].map(v => ({ v, r: 7 + 24 * Math.sqrt(v / maxVal) }));
              div.innerHTML = `<div class="legend"><p class="legend__title">${U.esc(title)}</p>
                <div class="legend__sizes">${sizes.map(s => `<span><i style="width:${s.r * 2}px;height:${s.r * 2}px;background:${color}"></i>${n0(s.v)} ${U.esc(unit)}</span>`).join('')}</div>
                ${key !== 'donors' ? '<p class="legend__row"><i class="legend__bank"></i> Eldoret blood bank</p>' : ''}</div>`;
              return div;
            };
            legend.addTo(map);
            if (key === 'counties') map.setView([0.6, 36.6], 6);
            else if (pts.length) map.fitBounds(L.latLngBounds(pts.concat(key === 'hospitals' ? [[bank.lat, bank.lng]] : [])), { padding: [40, 40], maxZoom: 11 });
            else map.setView([bank.lat, bank.lng], 10);
            return () => map.remove();
          }
        };
      }
    };
  }

  const mapPage = W.page({
    title: 'Map', lead: 'Where blood goes, and where donors come from.',
    views: [
      mapView('hospitals', 'Hospitals', 'hospital', 'Units sent from the Eldoret blood bank to each hospital.'),
      mapView('counties', 'Counties', 'county', 'Units received by hospitals, added up by county.'),
      mapView('donors', 'Donor areas', 'map', 'Donations by Uasin Gishu sub-county (estimated).')
    ]
  });

  // ==================================================================
  // FORECAST (prototype)
  // ==================================================================
  const forecast = W.page({
    title: 'Forecast', lead: 'Projected monthly donations and units requested, and the possible gap.',
    views: [{
      key: 'projection', label: 'Projection', icon: 'forecast', group: '',
      description: 'A simple trend projection of donations and of units requested, with the likely range.',
      filters: ['date', 'blood_group', 'product'],
      controls: [{ key: 'h', label: 'Look ahead', type: 'seg', options: [['3', '3 months'], ['6', '6 months']] }],
      async load(api) {
        const h = Number(api.ctl.h);
        const [don, req] = await Promise.all([
          api.service.timeseries({ metric: 'donations', grain: 'month', split: 'none' }, api.filters),
          api.service.timeseries({ metric: 'units_requested', grain: 'month', split: 'none' }, api.filters)
        ]);
        const vals = ts => ts.series.length ? ts.series[0].values : [];
        const dH = F.completePeriods(don.labels, vals(don)), rH = F.completePeriods(req.labels, vals(req));
        const banner = '<p class="proto" role="note"><b>Prototype.</b> A simple trend line, not a validated forecast. Do not use it for planning.</p>';
        if (dH.values.length < 3 || rH.values.length < 3) return { title: 'Projection', banner, empty: true };
        const last = [dH.labels[dH.labels.length - 1], rH.labels[rH.labels.length - 1]].sort().pop();
        const future = F.nextMonths(last, h), end = future[future.length - 1];
        const proj = hist => {
          const l = hist.labels[hist.labels.length - 1], months = F.nextMonths(l, 36), steps = months.indexOf(end) + 1;
          const pr = F.project(hist.values, steps), byLabel = {};
          months.slice(0, steps).forEach((m, i) => { byLabel[m] = { point: pr.point[i], lower: pr.lower[i], upper: pr.upper[i] }; });
          return { last: l, byLabel };
        };
        const dP = proj(dH), rP = proj(rH);
        const all = [...new Set(dH.labels.concat(rH.labels, Object.keys(dP.byLabel), Object.keys(rP.byLabel)))].sort();
        const at = (hist, l) => { const i = hist.labels.indexOf(l); return i > -1 ? hist.values[i] : null; };
        const line = (hist, p, k) => all.map(l => l === p.last ? at(hist, l) : p.byLabel[l] ? p.byLabel[l][k] : null);
        const rows = future.map(l => ({ month: U.dateLabel(l), don: dP.byLabel[l].point, req: rP.byLabel[l].point, gap: dP.byLabel[l].point - rP.byLabel[l].point }));
        const gap = rows.reduce((a, r) => a + r.gap, 0);
        return {
          title: `Donations and units requested, recorded and projected ${h} months ahead`,
          subtitle: 'Solid lines are recorded; dashed lines are projected, with the shaded likely range', source: `${RECORDS_SRC} · ${U.esc(periodOf(api.filters))}`,
          banner,
          figures: [
            { label: 'Projected donations', value: n0(rows.reduce((a, r) => a + r.don, 0)) },
            { label: 'Projected units requested', value: n0(rows.reduce((a, r) => a + r.req, 0)) },
            { label: 'Projected gap', value: (gap > 0 ? '+' : '') + n0(gap), note: gap < 0 ? 'Demand above donations' : 'Donations above demand', alert: gap < 0 },
            { label: 'History used', value: n0(dH.values.length), unit: 'months' }
          ],
          notes: ['A straight-line trend with a likely range. It does not know about seasons, drives or holidays.'],
          table: { cols: [{ key: 'month', label: 'Month' }, { key: 'don', label: 'Donations (projected)', num: true }, { key: 'req', label: 'Units requested (projected)', num: true }, { key: 'gap', label: 'Gap', num: true }], rows },
          chart: canvas => C.line(canvas, {
            labels: all.map(U.dateLabel), unit: 'units', valueTitle: 'Donations / units',
            series: [
              { name: 'Donations', values: all.map(l => at(dH, l)), color: C.COLORS.purple },
              { name: 'Donations (projected)', values: line(dH, dP, 'point'), color: C.COLORS.purple, dashed: true, band: [line(dH, dP, 'lower'), line(dH, dP, 'upper')] },
              { name: 'Units requested', values: all.map(l => at(rH, l)), color: '#9A929E' },
              { name: 'Units requested (projected)', values: line(rH, rP, 'point'), color: '#9A929E', dashed: true, band: [line(rH, rP, 'lower'), line(rH, rP, 'upper')] }
            ]
          })
        };
      }
    }]
  });

  return { overview, sourcing, processing, distribution, transfusions, map: mapPage, forecast, reports };
})();
