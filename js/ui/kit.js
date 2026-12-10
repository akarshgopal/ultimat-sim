// UI kit shared by every view: DOM helpers, number formatting, names, sortable tables.
// Exposes globalThis.UI. No dependencies.
(() => {
  'use strict';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MARKETS = () => globalThis.FoundryMarkets?.MARKETS || {};

  // ---------------------------------------------------------------- DOM
  function el(tag, attrs = {}, children = []) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue;
      if (k === 'text') node.textContent = v;
      else if (k === 'class') node.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
      else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else node.setAttribute(k, v === true ? '' : String(v));
    }
    for (const child of [].concat(children)) {
      if (child == null || child === false) continue;
      node.append(child instanceof Node ? child : String(child));
    }
    return node;
  }
  function svg(tag, attrs = {}) {
    const node = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) if (v != null) node.setAttribute(k, String(v));
    return node;
  }
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

  // ---------------------------------------------------------------- numbers
  function trim(v, digits) {
    const a = Math.abs(v);
    const d = a >= 100 ? 0 : a >= 10 ? Math.max(0, digits - 2) : a >= 1 ? Math.max(0, digits - 1) : digits;
    return Number(v.toFixed(Math.min(6, d))).toLocaleString('en-US', { maximumFractionDigits: Math.min(6, d) });
  }
  function num(v, digits = 3) {
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    if (a === 0) return '0';
    if (a >= 1e12) return trim(v / 1e12, digits) + 'T';
    if (a >= 1e9) return trim(v / 1e9, digits) + 'B';
    if (a >= 1e6) return trim(v / 1e6, digits) + 'M';
    if (a >= 1e4) return trim(v / 1e3, digits) + 'k';
    return trim(v, digits);
  }
  const usd = (v, digits = 3) => (Number.isFinite(v) ? (v < 0 ? '−$' : '$') + num(Math.abs(v), digits) : '—');
  function usdKg(v) {
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v);
    const s = a >= 100 ? a.toFixed(0) : a >= 1 ? a.toFixed(2) : a.toFixed(3);
    return (v < 0 ? '−$' : '$') + s;
  }
  function pct(v, digits = 1) {
    if (!Number.isFinite(v)) return '—';
    const p = v * 100;
    const a = Math.abs(p);
    return (a > 0 && a < 0.1 ? p.toFixed(3) : a < 1 ? p.toFixed(2) : p.toFixed(digits)) + '%';
  }
  const tonnes = t => (Number.isFinite(t) ? num(t) + ' t' : '—');

  // ---------------------------------------------------------------- names
  const SHORT = { hydrogen: 'H₂', ammonia: 'NH₃', methanol: 'Methanol', 'float-glass': 'Glass', oxygen: 'O₂' };
  const ORIGINS = Object.freeze([
    { id: 'ocean', label: 'Ocean' },
    { id: 'brine', label: 'Brine' },
    { id: 'air', label: 'Air' },
    { id: 'crust', label: 'Crustal rock' },
    { id: 'water', label: 'Fresh water' },
    { id: 'consumable', label: 'Consumables (sorbent, catalyst)' },
    { id: 'intermediate', label: 'Bought intermediates' },
  ]);
  const productName = key => MARKETS()[key]?.name || key || '—';
  const shortName = key => SHORT[key] || productName(key);
  // A recipe's name without its parenthetical detail: 'Green ammonia (SWRO + PEM + …)' → 'Green ammonia'.
  const pathwayLabel = pathway => (pathway?.name || '').replace(/\s*\([^)]*\)/g, '').trim() || pathway?.id || '—';
  const originLabel = id => ORIGINS.find(o => o.id === id)?.label || id;
  const originDot = id => el('span', { class: 'origin-dot', 'data-origin': id, title: originLabel(id) });
  function qualityTag(quality) {
    if (!quality) return null;
    return el('span', { class: 'tag ' + (quality === 'cited' ? 'is-cited' : 'is-screening'), text: quality,
      title: quality === 'cited' ? 'From a published source (see the data file)' : 'Screening estimate: a reasoned guess, not from a specific source' });
  }
  // "makes H₂ in-house ($1.62 vs $2.08 bought)"
  function inHouseText(integration) {
    if (!integration?.length) return '';
    return 'makes ' + integration.map(i => `${shortName(i.product)} in-house (${usdKg(i.makeUsdPerKg)} vs ${usdKg(i.buyUsdPerKg)} bought)`).join(', ');
  }

  // ---------------------------------------------------------------- industry units
  // The unit each market is usually quoted in, beside the model's $/kg: $/t for bulk commodities,
  // $/MMBtu for gas (methane HHV 55.5 MJ/kg = 0.0526 MMBtu/kg: $0.158/kg ≈ $3.00/MMBtu Henry Hub),
  // $/bbl for diesel (0.835 kg/L × 159 L = 132.8 kg/bbl). Hydrogen and rare earths stay in $/kg.
  const PER_TONNE = new Set(['cement', 'steel', 'salt', 'urea', 'ammonia', 'potash', 'methanol', 'ethylene', 'float-glass',
    'aluminium', 'copper-cathode', 'gypsum', 'caustic', 'magnesium', 'oxygen', 'co2', 'silicon', 'lithium', 'titanium', 'bromine']);
  const MMBTU_PER_KG_METHANE = 55.5 / 1055.06;
  const KG_PER_BBL_DIESEL = 0.835 * 158.987;
  function industryPrice(product, usdPerKg) {
    if (!Number.isFinite(usdPerKg)) return null;
    const sign = usdPerKg < 0 ? '−' : '';
    const v = Math.abs(usdPerKg);
    const money = x => sign + '$' + (x >= 100 ? Math.round(x).toLocaleString('en-US') : x >= 10 ? x.toFixed(1) : x.toFixed(2));
    if (product === 'methane') return money(v / MMBTU_PER_KG_METHANE) + '/MMBtu';
    if (product === 'diesel') return money(v * KG_PER_BBL_DIESEL) + '/bbl';
    if (PER_TONNE.has(product)) return money(v * 1000) + '/t';
    return null;
  }
  // A sub-line "≈ $83/t" for a table cell, or null where $/kg is already the usual unit.
  const industryPriceSub = (product, usdPerKg) => {
    const t = industryPrice(product, usdPerKg);
    return t ? el('span', { class: 'cell-sub', text: '≈ ' + t }) : null;
  };

  // ---------------------------------------------------------------- search
  // Everyday words for each market, so search finds what people call things ("steel" for DRI/HBI,
  // "fertilizer" for urea, ammonia and potash). Matched alongside the market's name and id.
  const KEYWORDS = {
    steel: 'steel iron ironmaking green steel', 'pv-module': 'solar panel solar module photovoltaic',
    polysilicon: 'solar silicon wafer', silicon: 'silicon metal', 'float-glass': 'window glass solar glass',
    urea: 'fertilizer fertiliser nitrogen', ammonia: 'fertilizer fertiliser nitrogen', potash: 'fertilizer fertiliser potassium',
    methane: 'natural gas lng e-methane synthetic gas fuel', methanol: 'e-methanol fuel chemical',
    diesel: 'fuel e-fuel synthetic fuel jet', hydrogen: 'h2 green hydrogen fuel', ethylene: 'plastic plastics olefin polymer',
    co2: 'carbon dioxide carbon capture dac', oxygen: 'o2', cement: 'concrete clinker building',
    'ndpr-oxide': 'rare earth magnet neodymium praseodymium', 'ndpr-oxide-separated': 'rare earth magnet neodymium praseodymium',
    'dytb-oxide': 'rare earth magnet dysprosium terbium', 'other-reo': 'rare earth', 'light-reo': 'rare earth',
    lithium: 'battery lithium carbonate', 'copper-cathode': 'copper wire', aluminium: 'aluminum',
    titanium: 'titanium metal aerospace', salt: 'sodium chloride', caustic: 'sodium hydroxide lye',
    magnesium: 'magnesium chloride', gluconic: 'food chemical', 'hydrogen-peroxide': 'bleach h2o2',
  };
  const searchText = key => `${key} ${productName(key)} ${KEYWORDS[key] || ''}`.toLowerCase();
  // True when every word of the query appears in the text (case-insensitive).
  const matches = (query, text) => {
    const words = String(query || '').toLowerCase().split(/\s+/).filter(Boolean);
    const t = String(text || '').toLowerCase();
    return words.every(w => t.includes(w));
  };
  // A search box: type="search", labelled, with a placeholder; calls onInput(value) as you type.
  const searchBox = (placeholder, onInput) => {
    const box = el('input', { class: 'control table-search', type: 'search', placeholder, 'aria-label': placeholder });
    box.addEventListener('input', () => onInput(box.value));
    return box;
  };

  // 'smooth', or 'auto' for visitors whose system asks for reduced motion (for scrollIntoView).
  const scrollBehavior = () => (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth');

  // ---------------------------------------------------------------- tables
  // columns: [{ key, label, num?: bool, get: row → sortable value, render?: row → Node|string, title? }]
  // opts: { sortKey, sortDir: 'asc'|'desc', rowHref?: row → '#/…', rowClass?: row → string, compact?,
  //         limit?: show the first n rows (after sorting) with a "Show all" button,
  //         csv?: file name → a "Download CSV" button exporting every row in the current order,
  //         remember?: a name → the reader's sort survives redraws (e.g. a scenario change) for the
  //         tab's session; sortKey/sortDir are then only the default }
  // Column entries may be null (conditional columns). A column may add csv: row → value for export;
  // otherwise numeric columns export their raw sort value and the rest their displayed text.
  // csvLabel overrides the header in the export (to name the unit of a raw number).
  function sortableTable(columns, rows, opts = {}) {
    columns = columns.filter(Boolean);
    let sortKey = opts.sortKey || null;
    let sortDir = opts.sortDir || 'desc';
    const memKey = opts.remember ? `foundry.sort.${opts.remember}` : null;
    if (memKey) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(memKey) || 'null');
        if (saved && columns.some(c => c.key === saved.key && c.get)) { sortKey = saved.key; sortDir = saved.dir === 'asc' ? 'asc' : 'desc'; }
      } catch { /* storage unavailable */ }
    }
    const table = el('table', { class: 'data-table' + (opts.compact ? ' compact' : '') });
    let sorted = rows;
    // opts.groupBy(row) → key keeps rows with the same key together (e.g. a material's price tiers):
    // groups sort as units, by the column's groupValue(members) if it has one (a total), else by their
    // best member; members keep opts.groupOrder order. render(row, meta) gets { first, size } of its group.
    const meta = new Map();
    const compare = (va, vb, dir) => {
      if (typeof va === 'number' || typeof vb === 'number') {
        const na = Number.isFinite(va) ? va : -Infinity;
        const nb = Number.isFinite(vb) ? vb : -Infinity;
        return (na - nb) * dir;
      }
      return String(va ?? '').localeCompare(String(vb ?? '')) * dir;
    };
    function sortRows() {
      const col = columns.find(c => c.key === sortKey);
      const dir = sortDir === 'asc' ? 1 : -1;
      meta.clear();
      if (!opts.groupBy) {
        const out = rows.slice();
        if (col?.get) out.sort((a, b) => compare(col.get(a), col.get(b), dir));
        for (const r of out) meta.set(r, { first: true, size: 1 });
        return out;
      }
      const groups = new Map();
      for (const r of rows) {
        const k = opts.groupBy(r);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
      }
      const list = [...groups.values()].map(members => {
        if (opts.groupOrder) members.sort(opts.groupOrder);
        let value = null;
        if (col?.get) {
          if (col.groupValue) value = col.groupValue(members);
          else {
            const best = members.slice().sort((a, b) => compare(col.get(a), col.get(b), -dir))[0];
            value = col.get(best);
          }
        }
        return { members, value };
      });
      if (col?.get) list.sort((a, b) => compare(a.value, b.value, dir));
      const out = [];
      for (const { members } of list) members.forEach((r, i) => { meta.set(r, { first: i === 0, size: members.length }); out.push(r); });
      return out;
    }
    const thead = el('thead');
    const tbody = el('tbody');
    table.append(thead, tbody);
    let expanded = !(opts.limit > 0 && rows.length > opts.limit);
    const more = expanded ? null : el('button', { type: 'button', class: 'link-button table-more',
      text: `Show all ${rows.length} rows`, onclick: () => { expanded = true; more.remove(); truncated?.remove(); draw(); } });
    // Printed instead of the button: a printout shows the rows on screen and says how many there are.
    const truncated = expanded ? null : el('span', { class: 'print-only table-truncated', text: `Showing the first ${opts.limit} of ${rows.length} rows` + (opts.csv ? ' (all of them are in Download CSV).' : '.') });
    const draw = () => {
      const head = el('tr');
      for (const c of columns) {
        // Sortable headers hold a button, so sorting works from the keyboard (Tab, Enter/Space) and
        // screen readers announce it; aria-sort on the header says the current order.
        const th = el('th', { scope: 'col', class: c.num ? 'num' : '', 'data-sort': c.get ? c.key : null, title: c.title || null },
          c.get ? el('button', { type: 'button', class: 'th-sort', text: c.label }) : c.label);
        if (c.key === sortKey) th.setAttribute('aria-sort', sortDir === 'asc' ? 'ascending' : 'descending');
        if (c.get) {
          th.addEventListener('click', () => {
            if (sortKey === c.key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
            else { sortKey = c.key; sortDir = c.num ? 'desc' : 'asc'; }
            if (memKey) { try { sessionStorage.setItem(memKey, JSON.stringify({ key: sortKey, dir: sortDir })); } catch { /* ignore */ } }
            opts.onSort?.(sortKey, sortDir);
            const hadFocus = th.contains(document.activeElement);
            draw();
            // The header is rebuilt; keep keyboard focus on this column's (new) sort button.
            if (hadFocus) thead.querySelector(`th[data-sort="${CSS.escape(c.key)}"] .th-sort`)?.focus();
          });
        }
        head.append(th);
      }
      thead.replaceChildren(head);
      sorted = sortRows();
      tbody.replaceChildren(...(expanded ? sorted : sorted.slice(0, opts.limit)).map(row => {
        const href = opts.rowHref?.(row);
        const m = meta.get(row) || { first: true, size: 1 };
        const cls = [opts.rowClass?.(row), m.size > 1 ? (m.first ? 'group-first' : 'group-cont') : null].filter(Boolean).join(' ');
        const tr = el('tr', { class: cls || null, 'data-href': href || null });
        if (href) tr.addEventListener('click', ev => { if (!ev.target.closest('a,button,input')) location.hash = href; });
        for (const c of columns) {
          const content = c.render ? c.render(row, m) : (c.get ? c.get(row) : '');
          tr.append(el('td', { class: c.num ? 'num' : '' }, content));
        }
        return tr;
      }));
    };
    draw();
    const wrap = el('div', { class: 'table-scroll' }, table);
    const csvBtn = opts.csv ? el('button', { type: 'button', class: 'link-button table-csv', text: 'Download CSV',
      title: 'Every row, in the current sort order; numbers unformatted (shares and ratios as fractions)',
      onclick: () => downloadFile(opts.csv.replace(/\.csv$/, '') + '.csv', toCsv([
        columns.map(c => c.csvLabel || c.label),
        ...sorted.map(row => columns.map(c => csvValue(c, row))),
      ]), 'text/csv') }) : null;
    if (!more && !csvBtn) return wrap;
    return el('div', {}, [wrap, (more || csvBtn) ? el('div', { class: 'table-foot' }, [more, truncated, csvBtn]) : null]);
  }

  // ---------------------------------------------------------------- export
  // Displayed text of a cell: its separate pieces (name and sub-line, tags, feed origins) joined by
  // " · ", while a phrase whose text runs on into a link ("buys " + link) stays one piece.
  function cellText(content) {
    const td = el('td', {}, content == null ? [] : content);
    const parts = [];
    let joinNext = false;
    const walk = node => {
      for (const n of node.childNodes) {
        if (n.nodeType === 3) {
          const t = n.textContent.replace(/\s+/g, ' ');
          if (!t.trim()) continue;
          if (joinNext && parts.length) parts[parts.length - 1] += t; else parts.push(t);
          joinNext = /\s$/.test(t) || /[,(]\s*$/.test(t);
        } else if (n.nodeType === 1) {
          const before = parts.length;
          walk(n);
          if (parts.length > before) joinNext = false;
        }
      }
    };
    walk(td);
    return parts.map(t => t.trim()).filter(Boolean).join(' · ');
  }
  function csvValue(c, row) {
    if (c.csv) return c.csv(row);
    if (c.num && c.get) {
      const v = c.get(row);
      if (typeof v === 'number' && Number.isFinite(v)) return v;
    }
    return cellText(c.render ? c.render(row) : c.get ? c.get(row) : '');
  }
  function toCsv(rows) {
    const cell = v => {
      if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '';
      const s = String(v);
      return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return rows.map(r => r.map(cell).join(',')).join('\r\n') + '\r\n';
  }
  function downloadFile(name, text, type = 'text/plain') {
    const url = URL.createObjectURL(new Blob([text], { type: type + ';charset=utf-8' }));
    const a = el('a', { href: url, download: name, hidden: true });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function kpi(label, value, sub) {
    return el('div', { class: 'kpi' }, [
      el('div', { class: 'kpi-label', text: label }),
      el('div', { class: 'kpi-value', text: value }),
      sub ? el('div', { class: 'kpi-sub', text: sub }) : null,
    ]);
  }

  // items: [{ label, color, title?, line? }]; line draws a thin swatch for line series.
  function legend(items) {
    return el('div', { class: 'chart-legend' }, items.map(it => {
      const swatch = el('span', { class: 'legend-swatch' + (it.line ? ' is-line' : '') });
      swatch.style.setProperty('--swatch', it.color);
      return el('span', { class: 'legend-item', title: it.title || null }, [swatch, el('span', { text: it.label })]);
    }));
  }

  // A value with a small bar under it; frac in [0, 1].
  function meter(text, frac, title) {
    return el('span', { class: 'meter-cell' }, [
      el('span', { text }),
      el('span', { class: 'meter', title }, el('span', { style: { width: (frac * 100).toFixed(1) + '%' } })),
    ]);
  }

  function card(title, subtitle, body, extraHead) {
    return el('section', { class: 'card' }, [
      el('div', { class: 'card-head' }, [
        el('div', {}, [el('h2', { text: title }), subtitle ? el('p', { text: subtitle }) : null]),
        extraHead || null,
      ]),
      ...[].concat(body),
    ]);
  }

  globalThis.UI = Object.freeze({
    el, svg, clamp,
    num, usd, usdKg, pct, tonnes,
    ORIGINS, productName, shortName, pathwayLabel, originLabel, originDot, qualityTag, inHouseText,
    sortableTable, scrollBehavior, kpi, legend, meter, card,
    toCsv, downloadFile,
    KEYWORDS, searchText, matches, searchBox,
    industryPrice, industryPriceSub,
  });
})();
