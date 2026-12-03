/**
 * UHAI PAGES — the dashboard sections app.js can show.
 * Overview, Sourcing, Processing, Distribution, Transfusions, Map and Forecast
 * are workspaces (views.js + workspace.js). About the data is a plain page;
 * Inventory adds itself (inventory.js).
 */
window.UhaiPages = (function () {
  'use strict';

  const U = window.UhaiUI;
  const C = window.UhaiCharts;
  const V = window.UhaiViews;
  const n0 = v => U.num(v, 0);
  const pct = v => C.fmt(v, '%');

  // ==================================================================
  // ABOUT THE DATA
  // ==================================================================
  const DATASET_NAMES = { sourcing: 'Donations', processing: 'Processing', distributions: 'Hospital deliveries', transfusions: 'Patient requests' };

  const about = {
    title: 'About the data',
    filters: [],
    mount(ctx) {
      ctx.el.innerHTML = `
        <div class="doc">
          <header class="ws-head">
            <h1 class="ws-head__title">About the data</h1>
            <p class="ws-head__lead">What each part of the dashboard is based on, and what is not recorded yet.</p>
          </header>
          <div data-q>${U.state('loading', 'Loading…')}</div>
        </div>`;
      const box = ctx.el.querySelector('[data-q]');
      (async () => {
        let q, R = null;
        try { q = await ctx.service.quality(); } catch (err) { box.innerHTML = U.state('error', 'This page could not be loaded.'); return; }
        try { R = await V.reports(); } catch (err) { /* monthly reports not built yet */ }
        const covTables = q.tables.filter(t => t.coverage);
        const months = [...new Set(covTables.flatMap(t => t.coverage.months.map(m => m.month)))].sort();
        const rows = months.map(m => Object.assign({ month: U.dateLabel(m) }, ...covTables.map(t => {
          const x = t.coverage.months.find(y => y.month === m);
          return { [t.name]: x ? x.records : 0 };
        })));
        const covCols = [{ key: 'month', label: 'Month' }].concat(covTables.map(t => ({ key: t.name, label: DATASET_NAMES[t.name], num: true })));

        box.innerHTML = `
          <section class="doc__block">
            <h2 class="doc__h">Three kinds of data</h2>
            <dl class="doc__defs">
              <div><dt>Reported</dt><dd>Figures copied from posted RBTC Eldoret and national (KNBTS) reports. Used in Overview.</dd></div>
              <div><dt>Monthly reports</dt><dd>${R ? `REDCap: the Eldoret blood bank and MTRH monthly reports and paediatric cancer patients’ transfusion orders (${U.esc(R.source)}). Totals only, ${n0(R.patients.patients)} patients and ${n0(R.patients.orders)} orders.` : 'REDCap monthly reports have not been built yet (tools/build_reports.py).'} The filters do not apply to them.</dd></div>
              <div><dt>Records</dt><dd>One row per donation, processed unit, hospital delivery or patient request. The filters apply.</dd></div>
            </dl>
          </section>
          <section class="doc__block">
            <h2 class="doc__h">Records in each dataset</h2>
            <dl class="ws-figs">${q.tables.map(t => `
              <div class="ws-fig"><dt>${U.esc(DATASET_NAMES[t.name] || t.name)}</dt>
                <dd><span class="ws-fig__value">${n0(t.rows)}</span><span class="ws-fig__unit">records</span></dd>
                <dd class="ws-fig__note">${t.coverage ? `${U.dateLabel(t.coverage.min)} – ${U.dateLabel(t.coverage.max)} · ` : 'Not dated · '}${pct(t.completeness_pct)} complete</dd></div>`).join('')}
            </dl>
            <div class="doc__chart"><canvas id="dq-cov" role="img" aria-label="Records per month by dataset"></canvas></div>
            <details class="doc__table"><summary>Records per month as a table</summary>${U.tableHtml(covCols, rows)}</details>
          </section>
          <section class="doc__block">
            <h2 class="doc__h">Good to know</h2>
            <ul class="doc__list">
              <li>Deficit means units ordered minus units supplied (hospitals) or amount ordered minus amount received (patient orders).</li>
              <li>Processing records are dated by processing day but carry no donation ID, so a unit cannot be traced back to its donor.</li>
              <li>Hospital deliveries do not record blood group, and patient requests do not record the hospital.</li>
              <li>Donors cannot be followed over time, so repeat donation is not measured.</li>
              <li>Packed red cells in Sourcing and donor areas on the Map are estimated, as those details are not recorded per donation.</li>
              <li>Map locations are approximate (town or area centres).</li>
              <li>A reactive screening result is not a confirmed infection.</li>
              ${R ? R.blood_bank.notes.concat(R.mtrh.notes, R.patients.notes).map(n => `<li>${U.esc(n)}</li>`).join('') : ''}
            </ul>
          </section>`;
        C.bar(box.querySelector('#dq-cov'), {
          labels: rows.map(r => r.month), unit: 'records', valueTitle: 'Records',
          series: covTables.map((t, i) => ({ name: DATASET_NAMES[t.name], values: rows.map(r => r[t.name]), color: [C.COLORS.purple, '#B9AEB7', '#5A47B5', C.COLORS.pink][i] }))
        });
      })();
      return { update() {} };
    }
  };

  return {
    overview: V.overview, sourcing: V.sourcing, processing: V.processing, distribution: V.distribution,
    transfusions: V.transfusions, map: V.map, forecast: V.forecast, about
  };
})();
