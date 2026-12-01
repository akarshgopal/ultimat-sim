// Designs view — engineer the equipment that gates abundance. Every design registered by
// engine/designs/*.js (contract: engine/designs/README.md) gets the same panel: presets and knobs →
// bill of materials → installed $ per kg/day, kWh/kg, idiot index, and its factors against the
// recipe; push it into the company simulation. The electrolyzer adds its solar $/kg H₂ curve.
// Below: what still blocks world tonnage in the scenario, and which of it a design covers.
(() => {
  'use strict';
  const PV_LEVELS = [
    { label: 'today', mult: 1, color: 'var(--series-2)' },
    { label: '3× cheaper', mult: 1 / 3, color: 'var(--series-4)' },
    { label: '10× cheaper', mult: 1 / 10, color: 'var(--series-3)' },
  ];
  const J_GRID = Array.from({ length: 30 }, (_, i) => Number((0.1 * (i + 1)).toFixed(1)));

  globalThis.Views.designs = {
    title: 'Designs',
    mount(root, { Store, UI, Charts, href, params: routeParams }) {
      const { el } = UI;
      const Company = globalThis.FoundryCompany;
      const ids = Object.keys(Store.DESIGNS);
      if (!ids.length) {
        root.append(el('p', { class: 'empty', text: 'No design modules loaded.' }));
        return null;
      }
      const id = ids.includes(routeParams.id) ? routeParams.id : ids[0];
      const D = Store.DESIGNS[id];
      const unitOwner = new Map(ids.flatMap(k => Store.DESIGNS[k].units.map(u => [u, k])));

      root.append(el('div', { class: 'view-title' }, [
        el('h1', { text: 'Designs' }),
        el('p', { text: 'Engineer the equipment that gates abundance. Pick a unit, turn its knobs, and see the bill of materials, $ per kg/day of capacity, kWh/kg and idiot index. Changes stay on this page until you press “Use this design”; units in use are marked ●.' }),
      ]));
      root.append(el('nav', { class: 'ds-tabs segmented', 'aria-label': 'Designs' }, ids.map(k => el('a', {
        href: href('designs', k), text: Store.DESIGNS[k].name, 'aria-current': k === id ? 'page' : null,
        class: Store.scenario.ds?.[k] ? 'is-active' : '',
      }))));
      // Phones: the same choice as a dropdown (the tab strip wraps into a tall block there).
      const picker = el('select', { class: 'control ds-picker', 'aria-label': 'Design' }, ids.map(k => el('option', {
        value: k, text: Store.DESIGNS[k].name + (Store.scenario.ds?.[k] ? ' ● in use' : ''),
      })));
      picker.value = id;
      picker.addEventListener('change', () => { location.hash = href('designs', picker.value); });
      root.append(el('label', { class: 'ds-picker-row' }, [el('span', { class: 'field-label', text: 'Design' }), picker]));

      // ---------------------------------------------------------------- state
      const fromScenario = Store.scenario.ds?.[id];
      let preset = fromScenario?.preset || (D.PRESETS.lean ? 'lean' : Object.keys(D.PRESETS)[0]);
      let overrides = { ...(fromScenario?.overrides || {}) };
      const params = () => ({ ...D.PRESETS[preset].params, ...overrides });
      const sites = Store.SITES.filter(s => s.coastal).sort((a, b) => b.pvKWhPerKWpDay - a.pvKWhPerKWpDay);
      let siteId = sites.find(s => s.id === 'chile-mejillones')?.id || sites[0]?.id;
      const isElectrolyzer = id === 'electrolyzer' && typeof D.lcoh === 'function';
      // An energy design (the solar array) re-prices the plant's solar supply, not a flowsheet unit.
      const isEnergy = D.kind === 'energy';
      const energyOwner = ids.find(k => Store.DESIGNS[k].kind === 'energy');

      // ---------------------------------------------------------------- controls
      const presetSeg = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Starting design' });
      for (const [key, p] of Object.entries(D.PRESETS)) {
        presetSeg.append(el('button', { type: 'button', 'data-preset': key, text: key === 'today' ? 'Today' : key === 'lean' ? 'Lean target' : (p.label || key).split(':')[0], title: p.label,
          onclick: () => { preset = key; overrides = {}; syncControls(); draw(); } }));
      }
      const controls = (D.CONTROLS || []).map(c => {
        if (c.options) {
          const select = el('select', { class: 'control', 'data-key': c.key }, c.options.map(([v, t]) => el('option', { value: String(v), text: t })));
          select.addEventListener('change', () => {
            const raw = c.options.find(([v]) => String(v) === select.value)?.[0];
            overrides[c.key] = raw ?? select.value;
            draw();
          });
          return { c, input: select, node: el('label', { class: 'field' }, [el('span', { class: 'field-label', text: c.label }), select]) };
        }
        const input = el('input', { type: 'range', min: c.min, max: c.max, step: c.step, 'data-key': c.key });
        const out = el('span', { class: 'ds-val' });
        input.addEventListener('input', () => { overrides[c.key] = Number(input.value); out.textContent = `${input.value} ${c.unit || ''}`; draw(); });
        return { c, input, out, node: el('label', { class: 'field' }, [el('span', { class: 'field-label' }, [c.label, el('small', { text: c.hint || '' })]), input, out]) };
      });
      const siteSelect = el('select', { class: 'control' }, sites.map(s => el('option', { value: s.id, text: `${s.name} — ${UI.num(s.pvKWhPerKWpDay)} kWh/kWp·d` })));
      siteSelect.value = siteId;
      siteSelect.addEventListener('change', () => { siteId = siteSelect.value; draw(); });
      const setActive = entry => {
        const ds = { ...(Store.scenario.ds || {}) };
        if (entry) ds[id] = entry; else delete ds[id];
        Store.update({ ds }, { immediate: true });
      };
      const useBtn = el('button', { type: 'button', class: 'button primary', text: 'Use this design in the company simulation',
        onclick: () => setActive({ preset, overrides: { ...overrides } }) });
      const clearBtn = el('button', { type: 'button', class: 'button', text: isEnergy ? 'Back to the scenario’s solar price' : 'Back to the recipe unit', onclick: () => setActive(null) });
      const useNote = el('p', { class: 'muted' });

      function syncControls() {
        const p = D.design(params()).params; // merged with defaults
        for (const b of presetSeg.children) b.setAttribute('aria-pressed', String(b.dataset.preset === preset));
        for (const { c, input, out } of controls) {
          // null = the design picks its own value (e.g. per reactor): park the slider mid-range.
          const v = p[c.key];
          input.value = String(v ?? (c.options ? c.options[0][0] : (c.min + c.max) / 2));
          if (out) out.textContent = v == null ? 'auto' : `${v} ${c.unit || ''}`.trim();
        }
      }

      const panel = el('aside', { class: 'card sticky ds-panel' }, [
        el('h2', { text: D.name }),
        D.summary ? el('p', { class: 'muted', text: D.summary }) : null,
        el('div', { class: 'field' }, [el('span', { class: 'field-label', text: 'Start from' }), presetSeg]),
        controls.length ? el('div', { class: 'form-section' }, [el('h3', { text: 'Design' }), ...controls.map(c => c.node)]) : null,
        isElectrolyzer ? el('div', { class: 'form-section' }, [el('h3', { text: 'Site' }), siteSelect]) : null,
        el('div', { class: 'form-section stack-tight' }, [useBtn, clearBtn, useNote]),
      ]);

      // ---------------------------------------------------------------- outputs
      const kpis = el('div', { class: 'kpis' });
      const chartHost = el('div');
      const bomHost = el('div');
      const nextHost = el('div');
      const mountHost = el('div');
      const lossHost = el('div');
      const bomCard = UI.card('Bill of materials', 'what the unit is made of. Mfg × = cost to make the part ÷ its raw materials; BoP = balance of plant, everything around the core unit.', bomHost);
      const main = el('div', { class: 'stack' }, [
        kpis,
        isElectrolyzer ? UI.card('Cost of hydrogen vs current density', 'solar-only $/kg at the selected site; stack + PV sized together by the utilization model; dot = this design', chartHost) : null,
        isEnergy ? UI.card('Mountings compared', 'this array on each mounting at the reference site (24° latitude, 2,000 kWh/kWp·yr on a fixed 20° mounting); hours = how long a load sized at half the array’s rating runs at full power', mountHost) : null,
        isEnergy ? UI.card('Losses', 'from the modules’ rating to the plant’s bus; the frozen site yields carry PVGIS’s flat 14% instead', lossHost) : null,
        bomCard,
        UI.card('What still blocks world tonnage', 'markets that do not pay back in the current scenario, by their largest cost per kg; equipment that has a design here is marked', nextHost),
      ]);
      root.append(el('div', { class: 'grid grid-sidebar' }, [panel, main]));

      function pvPrice() {
        const cfg = Company.mergeConfig(Store.toConfig(Store.scenario));
        return Company.squashUsd(cfg, 'pv', cfg.pv.capexUsdPerKWp);
      }

      function draw() {
        const d = D.design(params());
        const p = d.params;
        const o = isEnergy ? {} : D.simulatorOverride(p);
        const factors = Object.entries(o).map(([u, f]) => `${u} capex ×${UI.num(f.capexFactor, 2)}, energy ×${UI.num(f.energyFactor, 2)}${f.flexible === true ? ', sun-following' : f.flexible === false ? ', firmed' : ''}`).join(' · ');
        // A single-unit design compares with its recipe unit; multi-unit designs show per-unit factors.
        const recipes = Object.values(D.RECIPE || {});
        const recipe = recipes.length === 1 ? recipes[0] : null;
        const product = UI.productName(D.product);
        // Generic tiles, unless the design reports the same quantity itself (with more detail).
        const own = new Set((d.kpis || []).map(k => k.label));
        const base = isEnergy ? [] : [
          !own.has('Installed') && UI.kpi('Installed', UI.usd(d.installedUsdPerKgDay), `per kg/day of ${product}` + (recipe ? ` · recipe ${UI.usd(recipe.usdPerKgDay)}` : '')),
          !own.has('Idiot index') && UI.kpi('Raw materials', UI.usd(d.materialsUsdPerKgDay), `per kg/day · idiot index ${UI.num(d.idiotIndex, 2)}×`),
          !own.has('Energy') && UI.kpi('Energy', UI.num(d.kWhPerKg, 3) + ' kWh/kg', recipe ? `recipe ${UI.num(recipe.kWhPerKg, 3)} kWh/kg` : ''),
        ].filter(Boolean);
        const extra = [...(d.kpis || []).map(k => UI.kpi(k.label, k.value, k.sub)),
          isEnergy
            ? UI.kpi('Effect if used', 'solar ×' + UI.num(d.vsRecipe.energyPriceFactor, 2), `vs the simulator’s default $/kWh: capex ×${UI.num(d.vsRecipe.capexFactor, 2)}, yield ×${UI.num(d.vsRecipe.yieldFactor, 2)}; replaces the scenario’s solar price`)
            : UI.kpi('Effect if used', 'capex ×' + UI.num(Object.values(o)[0]?.capexFactor, 2), 'vs the recipe unit: ' + factors)];
        if (isEnergy) {
          mountHost.replaceChildren(UI.sortableTable([
            { key: 'label', label: 'Mounting', get: r => r.label, render: r => (r.mount === p.mount ? el('strong', { text: r.label }) : r.label) },
            { key: 'usd', label: '$/kWp', num: true, get: r => r.installedUsdPerKWp, render: r => UI.usd(r.installedUsdPerKWp, 0) },
            { key: 'yield', label: 'kWh/kWp·yr', num: true, get: r => r.yieldKWhPerKWpYear, render: r => UI.num(r.yieldKWhPerKWpYear, 0) },
            { key: 'kwh', label: '¢/kWh', num: true, get: r => r.usdPerKWh, render: r => UI.num(r.usdPerKWh * 100, 2) },
            { key: 'land', label: 'ha/MWp', num: true, get: r => r.landHaPerKWp, render: r => UI.num(r.landHaPerKWp * 1000, 2) },
            { key: 'hours', label: 'h/day at half rating', num: true, get: r => r.halfLoadHours, render: r => UI.num(r.halfLoadHours, 1) },
          ], D.compareMounts(p), { sortKey: 'kwh', sortDir: 'asc', compact: true, csv: 'solar-array-mountings' }));
          lossHost.replaceChildren(UI.sortableTable([
            { key: 'label', label: 'Loss', get: r => r.label, render: r => [r.label, el('span', { class: 'cell-sub', text: r.note || '' })] },
            { key: 'loss', label: '%', num: true, get: r => r.loss, render: r => UI.num(r.loss * 100, 2) },
          ], [...d.losses.items, { label: 'All losses', loss: d.losses.systemLoss, note: 'product of the items' }], { compact: true, csv: 'solar-array-losses' }));
        }
        if (isElectrolyzer) {
          const site = Store.siteById.get(siteId);
          const pv = pvPrice();
          const l = D.lcoh(p, site, { pvUsdPerKWp: pv });
          const opt = D.optimizeCurrentDensity({ ...p }, site, { pvUsdPerKWp: pv }).best;
          extra.push(
            UI.kpi('H₂ on sunlight', UI.usdKg(l.usdPerKg) + '/kg', `stack ${UI.usdKg(l.parts.stack)} · PV ${UI.usdKg(l.parts.pv)} at $${Math.round(pv)}/kWp`),
            UI.kpi('Utilization', UI.num(l.fullLoadHoursPerDay, 2) + ' h/day', `nameplate ${UI.num(l.nameplateFactor, 2)}× · stack life ${UI.num(l.stackLifeYears, 2)} yr`),
            UI.kpi('Best current density', `${opt.j} A/cm²`, `${UI.usdKg(opt.usdPerKg)}/kg at this PV price`),
          );
          const series = PV_LEVELS.map(level => ({
            key: level.label, label: `PV ${level.label} ($${Math.round(pv * level.mult)}/kWp)`, color: level.color,
            values: J_GRID.map(j => D.lcoh({ ...p, currentDensityAPerCm2: j }, site, { pvUsdPerKWp: pv * level.mult }).usdPerKg),
          }));
          const jIndex = J_GRID.reduce((best, j, i) => (Math.abs(j - p.currentDensityAPerCm2) < Math.abs(J_GRID[best] - p.currentDensityAPerCm2) ? i : best), 0);
          chartHost.replaceChildren(Charts.chartBlock({
            x: J_GRID.map(j => j + ' A/cm²'), series, kind: 'line', yFormat: v => UI.usdKg(v),
            xMarks: [{ index: jIndex, label: 'this design' }], endLabels: true,
            refLines: [{ y: 2, label: 'market H₂ $2/kg' }],
            ariaLabel: 'Solar-only hydrogen cost versus current density at three PV prices',
          }));
        }
        kpis.replaceChildren(...base, ...extra);

        // Bill of materials: d.bom, or d.parts in the same shape.
        const rows = d.bom || d.parts || [];
        const total = rows.reduce((a, r) => a + (r.usd || 0), 0);
        const basis = d.basis || 'per kg/day';
        const multiUnit = new Set(rows.map(r => r.unit).filter(Boolean)).size > 1;
        bomCard.querySelector('.card-head h2').textContent = `Bill of materials ${basis}`;
        bomHost.replaceChildren(UI.sortableTable([
          { key: 'part', label: 'Part', get: r => r.part,
            render: r => [r.part, el('span', { class: 'cell-sub', text: [multiUnit && r.unit, r.note].filter(Boolean).join(' · ') })] },
          { key: 'material', label: 'Material', get: r => r.material || '—' },
          // Bought-in rows (no material) have no mass or materials cost of their own.
          { key: 'kg', label: 'kg', num: true, get: r => r.kg ?? -1, render: r => (!r.material || r.kg == null ? '—' : UI.num(r.kg, 3)) },
          { key: 'mat', label: 'Materials $', num: true, get: r => r.usdMaterials ?? -1, render: r => (!r.material || r.usdMaterials == null ? '—' : UI.usd(r.usdMaterials, 3)) },
          { key: 'factor', label: 'Mfg ×', num: true, title: 'Manufacturing markup: cost to make the part ÷ its raw materials', get: r => r.manufacturing ?? -1, render: r => (r.manufacturing == null ? '—' : UI.num(r.manufacturing, 2) + '×') },
          { key: 'usd', label: '$', num: true, get: r => r.usd, render: r => el('strong', { text: UI.usd(r.usd, 3) }) },
          { key: 'share', label: 'Share', num: true, get: r => r.usd / total, render: r => UI.pct(r.usd / total, 0) },
        ], rows, { sortKey: 'usd', sortDir: 'desc', compact: true, csv: `bill-of-materials-${id}` }));

        const active = Store.scenario.ds?.[id];
        const applied = active && active.preset === preset && JSON.stringify(active.overrides || {}) === JSON.stringify(overrides);
        useBtn.disabled = !!applied;
        clearBtn.disabled = !active;
        useNote.classList.toggle('is-pending', !applied);
        useNote.textContent = applied
          ? (isEnergy ? `In use: every plant in the simulation runs on this array (${UI.usd(D.design(Store.designParams(id, active)).installedUsdPerKWp, 0)} per kWp); the scenario’s solar price is not used.` : `In use: the company simulation runs this design (${UI.usd(D.design(Store.designParams(id, active)).installedUsdPerKgDay)} per kg/day).`)
          : active
            ? `Not applied yet: the simulation still runs an earlier version (${active.preset}${Object.keys(active.overrides || {}).length ? ' + edits' : ''}). Press “Use this design” to apply these knobs.`
            : isEnergy ? 'Not applied: the simulation still uses the scenario’s solar price. Press “Use this design” to apply it.' : `Not applied: the simulation still uses the recipe ${D.units.join(', ')}. Press “Use this design” to apply it.`;
        drawNext();
      }

      let lastNextKey = null;
      function drawNext() {
        const key = Store.toQuery(Store.scenario);
        if (key === lastNextKey) return;
        lastNextKey = key;
        const board = Store.abundance();
        const rows = board.rows.filter(r => r.status === 'blocked');
        nextHost.replaceChildren(UI.sortableTable([
          { key: 'name', label: 'Material', get: r => UI.productName(r.product), render: r => [el('a', { href: href('pathways', r.pathwayId), text: UI.productName(r.product) }), el('span', { class: 'cell-sub', text: Store.pathwayById.get(r.pathwayId)?.name || '' })] },
          { key: 'demand', label: 'World demand', num: true, get: r => r.worldDemandT, render: r => UI.tonnes(r.worldDemandT) + '/yr' },
          { key: 'ratio', label: 'Cost ÷ price', num: true, get: r => r.costRatio, render: r => el('span', { class: 'is-neg', text: UI.num(r.costRatio, 2) + '×' }) },
          { key: 'blocker', label: 'Largest cost item', get: r => r.blocker?.label, render: r => {
            const b = r.blocker;
            if (!b) return '—';
            const owner = b.kind === 'unit' ? unitOwner.get(b.id) : b.kind === 'energy' ? energyOwner : null;
            return [`${b.label} ${UI.usdKg(b.usdPerKg)}/kg`, el('span', { class: 'cell-sub' }, owner
              ? el('a', { href: href('designs', owner), text: (Store.scenario.ds?.[owner] ? 'designed: ' : 'design available: ') + Store.DESIGNS[owner].name })
              : b.kind === 'unit' ? 'no design yet' : b.kind)];
          } },
        ], rows, { sortKey: 'demand', sortDir: 'desc', compact: true, csv: 'blocked-tonnage' }));
      }

      syncControls();
      draw();
      return Store.subscribe(() => draw());
    },
  };
})();
