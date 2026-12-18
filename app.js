'use strict';
const { compute, goalPlan, reverseAd, whatIfs, applyWhatIf, defaultState, fmt, num, div, ceil, clone, uid, MONTHS, GOALS } = Calc;
const KEY = 'pinkLizardSim.v1';
const PERIODS = { week: 'Weekly', month: 'Monthly', season: 'Seasonal', annual: 'Annual' };
const NAV = [['overview', 'Overview', 'layout-dashboard'], ['operations', 'Operations', 'truck'], ['employees', 'Employees', 'users'],
  ['expenses', 'Expenses', 'receipt'], ['marketing', 'Marketing', 'megaphone'], ['goals', 'Goal Planner', 'target'],
  ['whatif', 'What If?', 'flask-conical'], ['scenarios', 'Scenarios', 'layers'], ['settings', 'Settings', 'settings']];
const SECTIONS = { operations: ['ops', 'opMonths', 'seasonStart', 'mode', 'mix'], employees: ['tech', 'sales'], expenses: ['expenses'], marketing: ['marketing'], goals: ['goals'] };
const COLORS = ['#FF429D', '#62C8FF', '#34D399', '#FBBF24', '#A78BFA', '#F472B6', '#64748B', '#22D3EE'];

let store, S, R, GP, page = 'overview';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (v, d = 0) => Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: d }) : '—';
const pf = (v, d = 1) => Number.isFinite(v) ? v.toFixed(d) + '%' : '—';
const fu = (v, u) => v === null || v === undefined ? '—' : u === '$' ? fmt(v) : u === '%' ? pf(v) : nf(v, 1);
const cls = v => v < 0 ? 'neg' : '';
const per = () => store.settings.period;

/* ---------- Store ---------- */
function merge(def, src) {
  if (Array.isArray(def)) return Array.isArray(src) ? src : def;
  if (def && typeof def === 'object') {
    const o = { ...def };
    if (src && typeof src === 'object' && !Array.isArray(src)) for (const k in src) o[k] = k in def ? merge(def[k], src[k]) : src[k];
    return o;
  }
  return src === undefined || src === null || typeof src === 'object' ? def : src;
}
function presets() {
  const cons = defaultState(), real = defaultState(), agg = defaultState();
  Object.assign(cons.ops, { jobs: 30, ticket: 500, weatherDays: 3 }); cons.marketing.paid[0].close = 30;
  Object.assign(agg.ops, { jobs: 60, ticket: 600, crews: 2 }); agg.tech.count = 3; agg.sales.count = 3; agg.marketing.paid[0].spend = 2000;
  return [['Conservative', cons], ['Realistic', real], ['Aggressive', agg]].map(([name, state]) => ({ id: uid(), name, state, saved: clone(state) }));
}
function fresh() {
  const scenarios = presets();
  return { scenarios, activeId: scenarios[1].id, settings: { period: 'season', marginGood: 30, marginWarn: 15, utilWarn: 85, collapsed: false, compare: null } };
}
function normalize(d) {
  if (!d || !Array.isArray(d.scenarios)) return null;
  const scenarios = d.scenarios.filter(x => x && typeof x.state === 'object' && x.state)
    .map(x => ({ id: String(x.id || uid()), name: String(x.name || 'Scenario').slice(0, 60), state: merge(defaultState(), x.state), saved: x.saved ? merge(defaultState(), x.saved) : null }));
  if (!scenarios.length) return null;
  const st = { scenarios, activeId: d.activeId, settings: merge(fresh().settings, d.settings || {}) };
  if (!scenarios.some(x => x.id === st.activeId)) st.activeId = scenarios[0].id;
  return st;
}
function load() { try { return normalize(JSON.parse(localStorage.getItem(KEY))) || fresh(); } catch (e) { return fresh(); } }
const active = () => store.scenarios.find(x => x.id === store.activeId);
let saveT;
function save() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify(store)); const el = $('#saved'); el.classList.add('show'); clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('show'), 1400); }
    catch (e) { alert('Could not save to this browser (storage blocked or full). Export a JSON backup from Scenarios.'); }
  }, 250);
}
const root = p => p.startsWith('$.') ? [store.settings, p.slice(2)] : [S, p];
const get = p => { const [o, k] = root(p); return k.split('.').reduce((a, x) => a == null ? a : a[x], o); };
function set(p, v) { const [o, k] = root(p); const ks = k.split('.'); const last = ks.pop(); ks.reduce((a, x) => a[x], o)[last] = v; }

/* ---------- Controls ---------- */
const tipH = t => t ? `<span class="tip" tabindex="0" role="note" aria-label="${esc(t)}" data-tip="${esc(t)}">i</span>` : '';
const pctOf = (v, a, b) => Math.max(0, Math.min(100, (v - a) / (b - a) * 100));
const r2 = v => +num(v).toFixed(2);
function numBox(path, o = {}, id = '') {
  const u = o.u || '', v = num(get(path)), pre = u === '$', suf = u && !pre;
  return `<div class="num ${suf ? 'has-suf' : ''} ${o.small ? 'small' : ''}">${pre ? '<span class="pre">$</span>' : ''}<input type="number" ${id ? `id="${id}"` : `aria-label="${esc(o.label || path)}"`} data-path="${path}" min="${o.min ?? 0}" ${o.hard != null ? `max="${o.hard}"` : ''} step="${o.step || 1}" value="${r2(v)}" ${pre ? 'style="padding-left:22px"' : ''}>${suf ? `<span class="suf">${u}</span>` : ''}</div>`;
}
function field(path, label, o = {}) {
  const { min = 0, max = 100, step = 1, tip = '' } = o, v = num(get(path)), id = 'f-' + path.replace(/[.$]/g, '-');
  if (o.u === '%' && o.hard == null) o.hard = 100;
  return `<div class="field"><div class="f-head"><label for="${id}">${label}</label>${tipH(tip)}</div><div class="f-row">
    <input type="range" aria-label="${esc(label)} slider" min="${min}" max="${max}" step="${step}" value="${Math.min(max, v)}" data-path="${path}" style="--p:${pctOf(v, min, max)}%">
    ${numBox(path, o, id)}</div></div>`;
}
const toggle = (path, label, tip = '', rerender = false) => `<label class="switch"><input type="checkbox" data-path="${path}" ${get(path) ? 'checked' : ''} ${rerender ? 'data-rerender' : ''}>${label}${tipH(tip)}</label>`;
const select = (path, label, options, tip = '', isNum = false) => `<div class="field sel-field"><div class="f-head"><label for="s-${path}">${label}</label>${tipH(tip)}</div>
  <select id="s-${path}" data-path="${path}" data-rerender ${isNum ? 'data-num' : ''}>${options.map(([v, t]) => `<option value="${v}" ${String(get(path)) === String(v) ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></div>`;
const text = (path, label) => `<input class="input" type="text" data-path="${path}" data-str aria-label="${esc(label)}" value="${esc(get(path))}" maxlength="60">`;
const out = name => `<div data-out="${name}"></div>`;
const head = (title, sub, actions = '') => `<div class="page-head"><div><h1>${title}</h1><p>${sub}</p></div><div class="btns">${actions}</div></div>`;
const resetBtn = sec => `<button class="btn ghost" data-act="resetSection" data-sec="${sec}"><i data-lucide="rotate-ccw"></i>Reset section</button>`;
const alertH = (c, msg, icon) => `<div class="alert ${c}"><i data-lucide="${icon || { red: 'octagon-alert', yellow: 'triangle-alert', green: 'circle-check', blue: 'info' }[c]}"></i><div>${msg}</div></div>`;
const stat = (label, v, c = '') => `<div class="stat"><span>${label}</span><b class="${c}">${v}</b></div>`;
const rows = list => `<div class="rows">${list.map(([a, b, c = '']) => `<div><span class="muted">${a}</span><b class="${c}">${b}</b></div>`).join('')}</div>`;
const modeSelect = () => select('mode', 'Job projection mode', [['manual', 'Manual job mode'], ['marketing', 'Marketing-driven mode']],
  'Manual: you set completed jobs; marketing numbers are informational. Marketing-driven: jobs are the sum of customers from every acquisition channel.');

/* ---------- Pages ---------- */
const PAGES = {}, OUT = {}, CHARTS = {};
const KPIS = [
  ['revenue', 'Total revenue', 'dollar-sign', p => p.revenue, fmt, 'Completed jobs × average ticket for the selected period.', 1],
  ['profit', 'Operating profit (pre-tax)', 'trending-up', p => p.profit, fmt, 'Revenue minus every operating cost: labor, marketing, fixed, per-job costs and fees. Before income tax.', 1],
  ['margin', 'Profit margin', 'percent', p => p.margin, v => pf(v), 'Operating profit ÷ revenue.'],
  ['expenses', 'Total expenses', 'receipt', p => p.expenses, fmt, 'All operating costs. Excludes the income tax reserve. Financing payments are treated as cash outflows.'],
  ['takeHome', 'Owner take-home (est.)', 'wallet', p => p.takeHome, fmt, 'Operating profit minus the estimated income tax reserve.', 1],
  ['jobs', 'Completed jobs', 'check-check', p => p.jobs, v => nf(v, 1), 'Projected completed jobs in the selected period.'],
  ['ticket', 'Average ticket', 'tag', () => R.ticket, fmt, 'Revenue ÷ jobs. Uses service-mix or channel tickets when those modes are on.'],
  ['ppj', 'Profit per job', 'coins', () => div(R.month.profit, R.jobs), fmt, 'Operating profit ÷ jobs, after fixed costs are spread across jobs.'],
  ['pph', 'Profit per working hour', 'clock', () => R.pph, fmt, 'Monthly operating profit ÷ crew hours spent on jobs (job time + travel/setup).'],
  ['be', 'Break-even jobs', 'scale', p => p.breakEven, v => v === null ? 'Not reachable' : nf(v), 'Jobs needed in this period for contribution per job to cover fixed costs, marketing and fixed payroll.']
];

PAGES.overview = () => `${head('Overview', `${esc(S.company)} · ${PERIODS[per()]} projection. Simplified cash-flow estimates, not formal accounting.`,
  `<button class="btn" data-act="csv"><i data-lucide="download"></i>CSV</button><button class="btn" data-act="print"><i data-lucide="printer"></i>Print</button>`)}
  <div class="grid kpis">${KPIS.map(([k, label, icon, , , tip, hero]) => `<div class="card kpi ${hero ? 'hero' : ''}"><div class="k-label">${label}${tipH(tip)}</div><div class="k-val" data-kpi="${k}">—</div><i data-lucide="${icon}" class="k-icon"></i></div>`).join('')}</div>
  <div class="card mt"><h3><i data-lucide="activity"></i>Business health</h3>${out('health')}</div>
  <div class="grid g2 mt">
    <div class="card span2"><h3><i data-lucide="bar-chart-3"></i>Revenue, expenses & profit by month<span class="right muted" style="font-weight:400;font-size:12px">Off-season months show year-round costs</span></h3><div class="chart-box tall"><canvas id="chMonthly"></canvas></div></div>
    <div class="card"><h3><i data-lucide="pie-chart"></i>Expense distribution · ${PERIODS[per()]}</h3><div class="chart-box"><canvas id="chExp"></canvas></div></div>
    <div class="card"><h3><i data-lucide="line-chart"></i>Cumulative profit from season start</h3><div class="chart-box"><canvas id="chCum"></canvas></div></div>
    <div class="card"><h3><i data-lucide="target"></i>Projected vs target</h3><div class="chart-box"><canvas id="chGoal"></canvas></div></div>
    <div class="card"><h3><i data-lucide="users"></i>Customer acquisition sources (monthly)</h3><div class="chart-box"><canvas id="chSrc"></canvas></div></div>
  </div>
  <div class="card mt"><h3><i data-lucide="lightbulb"></i>Automated insights</h3>${out('insights')}</div>`;

OUT.health = () => {
  const g = GP, cap = R.cap, st = store.settings, m = R.season.margin;
  const paid = R.mkt.paid.filter(c => c.spend > 0);
  const adContrib = paid.reduce((t, c) => t + c.adContribution, 0);
  const cats = Object.entries(R.season.cats).sort((a, b) => b[1] - a[1]);
  const items = [
    [g.attainment >= 100 ? 'green' : g.attainment >= 80 ? 'yellow' : 'red', 'Financial goal', `${g.label}: ${fu(g.projected, g.unit)} of ${fu(g.target, g.unit)} (${pf(g.attainment, 0)}).`],
    [cap.utilization > 100 ? 'red' : cap.utilization > st.utilWarn ? 'yellow' : 'green', 'Operating capacity', cap.utilization > 100 ? `Projected jobs exceed capacity by ${nf(cap.over, 1)} jobs/month.` : `${pf(cap.utilization, 0)} utilized; room for ${nf(Math.floor(cap.unused))} more jobs/month.`],
    paid.length ? [adContrib > 0 && paid.every(c => c.roas >= c.targetRoas) ? 'green' : adContrib > 0 ? 'yellow' : 'red', 'Advertising', `Paid ads ${adContrib >= 0 ? 'add' : 'lose'} ${fmt(Math.abs(adContrib))}/month in contribution. ${paid.map(c => `${esc(c.name)}: ${c.roas.toFixed(1)}x ROAS (target ${c.targetRoas}x)`).join('; ')}.`] : ['blue', 'Advertising', 'No paid advertising spend entered.'],
    [m >= st.marginGood ? 'green' : m >= st.marginWarn ? 'yellow' : 'red', 'Profit margin', `${pf(m)} seasonal margin. Healthy is ${st.marginGood}%+, caution below ${st.marginWarn}% (change in Settings).`],
    ['blue', 'Largest expense', cats[0] && cats[0][1] > 0 ? `${cats[0][0]}: ${fmt(cats[0][1])} per season (${pf(div(cats[0][1], R.season.expenses) * 100, 0)} of expenses).` : 'No expenses entered.'],
    [g.gap <= 0 ? 'green' : g.attainment >= 80 ? 'yellow' : 'red', g.gap <= 0 ? 'Ahead of target' : 'Behind target', g.gap <= 0 ? `Projection beats the target by ${fu(-g.gap, g.unit)}.` : `Projection is ${fu(g.gap, g.unit)} short of the target.`]
  ];
  return `<div class="health">${items.map(([c, t, d]) => `<div class="h-item"><span class="dot ${c}"></span><div><b>${t}</b><p>${d}</p></div></div>`).join('')}</div>`;
};

OUT.insights = () => {
  const L = [], g = GP, cap = R.cap, j = R.jobs, c = R.unit.c;
  if (g.req && g.req.jobsMonth > cap.capacity + 1e-9) L.push(`Your current crew capacity (${nf(Math.floor(cap.capacity))} jobs/month) is insufficient to reach your target, which needs ${g.req.jobsMonth} jobs/month.`);
  if (g.req && g.req.jobsMonth > ceil(j)) L.push(`Your business needs ${g.req.jobsMonth - ceil(j)} additional jobs per month to reach the ${g.label.toLowerCase()} target.`);
  else if (g.req) L.push(`Your projection already meets the ${g.label.toLowerCase()} target.`);
  if (!g.req && g.reason) L.push(g.reason);
  if (j > 0) L.push(`Increasing your average ticket by $50 would generate an additional ${fmt(50 * j)} in monthly revenue (about ${fmt(50 * (1 - R.rates.revRate) * j)} profit) at your current ${nf(j, 1)} jobs/month.`);
  R.mkt.paid.filter(p => p.spend > 0).forEach(p => L.push(p.cac > p.contribPerCust
    ? `Your ${esc(p.name)} cost per acquisition (${fmt(p.cac)}) exceeds your contribution per customer (${fmt(p.contribPerCust)}), so the channel loses money on first jobs.`
    : `Each ${esc(p.name)} customer costs ${fmt(p.cac)} to acquire and contributes ${fmt(p.contribPerCust - p.cac)} after ad cost.`));
  L.push(c > 0 ? `Break-even is ${R.month.breakEven} jobs per month; every job after that adds about ${fmt(c)} of profit.` : `Each job loses ${fmt(-c)} after variable costs, commissions and fees. Raise prices or lower per-job costs.`);
  if (div(R.costs.payroll, R.revenue) > 0.45) L.push(`Labor is ${pf(div(R.costs.payroll, R.revenue) * 100, 0)} of revenue, which is high for exterior cleaning.`);
  if (cap.over > 0) L.push(`Projected jobs exceed capacity by ${nf(cap.over, 1)}/month, so about ${fmt(cap.over * R.ticket)} of monthly revenue may not be deliverable.`);
  else if (cap.unused >= 1 && c > 0) L.push(`You have room for about ${Math.floor(cap.unused)} more jobs/month, worth up to ${fmt(Math.floor(cap.unused) * c)} in monthly profit if you can find the demand.`);
  if (R.mkt.overAttributed > 0) L.push(`Channel customers total ${nf(R.mkt.overAttributed, 1)} more than your ${nf(j)} jobs/month. In manual mode, check your channel estimates.`);
  const best = whatIfs(S)[0]; if (best && best.dProfit > 0) L.push(`Best single lever from What If?: ${best.label} (${fmt(best.dProfit)} seasonal profit).`);
  return `<ul class="insights">${L.map(x => `<li>${x}</li>`).join('')}</ul>`;
};

CHARTS.overview = () => {
  const p = R[per()], cal = R.calendar;
  chart('chMonthly', 'bar', { labels: cal.map(m => m.name + (m.inSeason ? '' : ' ·off')), datasets: [
    ds('Revenue', cal.map(m => m.revenue), COLORS[1]), ds('Expenses', cal.map(m => m.expenses), '#475569'),
    ds('Profit', cal.map(m => m.profit), COLORS[0], { backgroundColor: c => c.raw < 0 ? '#F87171' : COLORS[0] })] });
  const cats = Object.entries(p.cats).filter(x => x[1] > 0);
  chart('chExp', 'doughnut', { labels: cats.map(x => x[0]), datasets: [{ data: cats.map(x => x[1]), backgroundColor: COLORS, borderColor: '#151A24', borderWidth: 2 }] });
  const order = Array.from({ length: 12 }, (_, i) => cal[(num(S.seasonStart) + i) % 12]);
  let a = 0, b = 0;
  const sets = [ds('Projected cumulative profit', order.map(m => (a += m.profit)), COLORS[0], { type: 'line', fill: true, backgroundColor: 'rgba(255,66,157,.12)', tension: .3, pointRadius: 3 })];
  if (GP.req) sets.push(ds('Required pace for goal', order.map(m => (b += m.inSeason ? GP.req.profitMonth : m.profit)), COLORS[1], { type: 'line', borderDash: [6, 5], pointRadius: 0, tension: .3, backgroundColor: 'transparent' }));
  chart('chCum', 'line', { labels: order.map(m => m.name), datasets: sets });
  chart('chGoal', 'bar', { labels: ['Target', 'Projected'], datasets: [ds(GP.label, [GP.target, GP.projected], [COLORS[1], GP.projected >= GP.target ? COLORS[2] : COLORS[0]])] },
    { indexAxis: 'y', plugins: { legend: { display: false } }, money: GP.unit === '$', unit: GP.unit });
  const src = R.mkt.sources.filter(x => x[1] > 0);
  chart('chSrc', 'doughnut', { labels: src.map(x => x[0]), datasets: [{ data: src.map(x => x[1]), backgroundColor: COLORS, borderColor: '#151A24', borderWidth: 2 }] }, { money: false });
};

PAGES.operations = () => `${head('Operations & revenue', 'Job volume, pricing, schedule and crew capacity.', resetBtn('operations'))}
  <div class="grid g2">
    <div class="card"><h3><i data-lucide="briefcase"></i>Volume & pricing</h3>
      ${modeSelect()}
      ${S.mode === 'manual' ? field('ops.jobs', 'Completed jobs per month', { max: 200, tip: 'Projected completed jobs in an average in-season month.' }) : alertH('blue', 'Jobs come from your acquisition channels on the Marketing page.')}
      ${S.mix.enabled ? alertH('blue', 'Average ticket and job duration come from the service mix below.') : field('ops.ticket', 'Average ticket price', { u: '$', min: 100, max: 2000, step: 10, tip: 'Average revenue per completed job. In marketing-driven mode, used for non-paid channels.' })}
      ${select('seasonStart', 'Operating season start month', MONTHS.map((m, i) => [i, m]), 'First month of the operating season.', true)}
      ${field('opMonths', 'Operating months per year', { min: 1, max: 12, hard: 12, tip: 'Months you operate. Season-only costs, payroll and marketing run only in these months.' })}
    </div>
    <div class="card"><h3><i data-lucide="calendar-clock"></i>Schedule & crews</h3>
      ${field('ops.daysPerWeek', 'Working days per week', { min: 1, max: 7, hard: 7, tip: 'Days crews work each week.' })}
      ${field('ops.hoursPerDay', 'Working hours per day', { min: 1, max: 14, hard: 24, step: .5, u: 'h', tip: 'Hours each crew works per day.' })}
      ${S.mix.enabled ? '' : field('ops.jobHours', 'Average job duration', { min: .5, max: 12, step: .25, u: 'h', tip: 'On-site time per job.' })}
      ${field('ops.travelMin', 'Travel & setup per job', { max: 180, step: 5, u: 'min', tip: 'Drive, setup and breakdown time per job.' })}
      ${field('ops.weatherDays', 'Weather days lost per month', { max: 15, hard: 31, step: .5, tip: 'Working days lost to rain or cold each month. Subtracted from available working days.' })}
      ${field('ops.crews', 'Active crews', { min: 1, max: 10, tip: 'Crews working jobs at the same time. Each crew needs at least one person.' })}
    </div>
    <div class="card"><h3><i data-lucide="dollar-sign"></i>Revenue</h3>${out('opsRevenue')}</div>
    <div class="card"><h3><i data-lucide="gauge"></i>Capacity</h3>${out('capacity')}</div>
  </div>
  <details class="adv mt" ${S.mix.enabled ? 'open' : ''}><summary><i data-lucide="layers-3"></i>Advanced: service mix</summary><div class="inner">
    <div class="btns" style="justify-content:space-between">${toggle('mix.enabled', 'Detailed service mix mode (off = simple average ticket)', 'When on, the weighted price, duration and material cost below are used everywhere.', true)}
      <button class="btn sm" data-act="normalize"><i data-lucide="scale"></i>Normalize to 100%</button></div>
    <div class="table-wrap mt"><table class="edit-table"><thead><tr><th>Service</th><th>% of jobs</th><th>Avg price</th><th>Duration</th><th>Material cost</th></tr></thead><tbody>
    ${S.mix.services.map((x, i) => `<tr><td>${text(`mix.services.${i}.name`, 'Service name')}</td><td>${numBox(`mix.services.${i}.pct`, { u: '%', hard: 100, step: .5, small: 1, label: 'Percent of jobs' })}</td>
      <td>${numBox(`mix.services.${i}.price`, { u: '$', step: 10, small: 1, label: 'Price' })}</td><td>${numBox(`mix.services.${i}.hours`, { u: 'h', step: .25, small: 1, label: 'Hours' })}</td>
      <td>${numBox(`mix.services.${i}.material`, { u: '$', step: 1, small: 1, label: 'Material' })}</td></tr>`).join('')}</tbody></table></div>
    ${out('mix')}</div></details>`;

OUT.opsRevenue = () => {
  const m = R.month.revenue, wd = R.cap.workingDays;
  return rows([['Daily revenue', fmt(div(m, wd))], ['Weekly revenue', fmt(R.week.revenue)], ['Monthly revenue', fmt(m)], ['Seasonal revenue', fmt(R.season.revenue)],
    ['Annual revenue', fmt(R.annual.revenue)], ['Jobs per working day', nf(R.cap.jobsPerDay, 2)], ['Jobs per week', nf(R.cap.jobsPerWeek, 1)],
    ['Revenue per working hour', fmt(div(m, R.jobs * R.cap.hpj))], ['Revenue per crew (monthly)', fmt(div(m, R.cap.crews))], ['Average ticket', fmt(R.ticket)]]);
};
OUT.capacity = () => {
  const c = R.cap, w = [];
  if (c.over > 0) {
    const opts = [`${c.crewsNeeded ?? '—'} crews total (+${Math.max(0, (c.crewsNeeded || 0) - c.crews)})`];
    if (c.daysPerWeekNeeded !== null && c.daysPerWeekNeeded <= 7) opts.push(`${nf(c.daysPerWeekNeeded, 1)} working days/week`);
    if (c.hoursPerDayNeeded !== null && c.hoursPerDayNeeded <= 14) opts.push(`${nf(c.hoursPerDayNeeded, 1)} hours/day per crew`);
    w.push(alertH('red', `Projected demand (${nf(R.jobs, 1)} jobs/month) exceeds achievable output (${nf(c.capacity, 1)}). To meet demand you need ${opts.join(', or ')}. Financials still show projected demand; achievable revenue is ${fmt(c.achievableRevenue)}/month.`));
  }
  if (c.people < c.crews) w.push(alertH('red', `${c.crews} crews but only ${c.people} worker(s) (technicians${S.tech.ownerField ? ' + owner' : ''}). Each crew needs at least one person.`));
  return `<div class="stats">${stat('Max job capacity / month', nf(c.capacity, 1))}${stat('Crew utilization', pf(c.utilization, 0), c.utilization > 100 ? 'neg' : c.utilization > store.settings.utilWarn ? 'warn-t' : 'pos')}
    ${stat('Unused capacity', nf(c.unused, 1) + ' jobs')}${stat('Working days / month', nf(c.workingDays, 1))}${stat('Hours per job incl. travel', nf(c.hpj, 2))}
    ${stat('Projected vs achievable', `${nf(R.jobs, 1)} / ${nf(c.achievableJobs, 1)}`)}</div><div class="mt">${w.join('')}</div>`;
};
OUT.mix = () => {
  const t = S.mix.services.reduce((a, x) => a + num(x.pct), 0), w = Math.abs(t - 100) > 0.01;
  const total = t || 1, wv = k => S.mix.services.reduce((a, x) => a + num(x.pct) / total * num(x[k]), 0);
  return `<div class="stats mt">${stat('Total of jobs', pf(t), w ? 'neg' : 'pos')}${stat('Weighted avg ticket', fmt(wv('price')))}${stat('Weighted duration', nf(wv('hours'), 2) + ' h')}${stat('Weighted material / job', fmt(wv('material'), 2))}</div>
    ${w ? `<div class="mt">${alertH('yellow', 'Service percentages should total 100%. Values are weighted by their share of the total; use Normalize to fix.')}</div>` : ''}
    <p class="note">When detailed mode is on, the per-job expenses marked “Material” on the Expenses page are replaced by the weighted material cost, so materials are never counted twice.</p>`;
};

PAGES.employees = () => {
  const t = S.tech;
  return `${head('Employees & commissions', 'Technician and sales compensation. Monthly figures are for an in-season month.', resetBtn('employees'))}
  <div class="grid g2">
    <div class="card"><h3><i data-lucide="hard-hat"></i>Technicians</h3>
      ${field('tech.count', 'Number of technicians', { max: 30, tip: 'Hired field technicians (not counting the owner).' })}
      ${select('tech.model', 'Compensation model', [['commission', 'Commission-based'], ['hourly', 'Hourly'], ['hybrid', 'Hourly plus commission']], 'How technicians are paid.')}
      ${t.model !== 'hourly' ? select('tech.pool', 'Commission calculation', [['shared', 'Shared crew commission pool'], ['individual', 'Individual commission per assigned technician']]) +
        alertH('blue', t.pool === 'shared' ? 'Shared pool: one commission (e.g. 20% of the job) is split among the technicians on the job. The cost does not change with crew size.' : `Individual: every technician on the job earns the full rate, so the cost is rate × technicians per crew (currently ${nf(R.rates.techsPerCrew, 2)}).`) +
        field('tech.commission', 'Technician commission', { u: '%', max: 50, step: .5, tip: 'Percent of revenue on jobs completed by hired technicians.' }) : ''}
      ${t.model !== 'commission' ? field('tech.wage', 'Hourly wage', { u: '$', max: 60, step: .5, tip: 'Hourly pay per technician.' }) + field('tech.paidHours', 'Paid hours per technician / week', { max: 60, hard: 168, tip: 'Paid hours each week during the season. Hourly pay is a fixed cost: it is paid whether or not jobs come in.' }) : ''}
      ${field('tech.pctJobs', 'Jobs completed by hired technicians', { u: '%', tip: 'Share of jobs where technician commission applies. Commissions apply only to this revenue.' })}
      ${field('tech.burden', 'Employer payroll burden', { u: '%', max: 40, step: .5, tip: 'Employer taxes, workers comp and similar costs as a percent of all wages and commissions.' })}
      ${toggle('tech.ownerField', 'Owner works in the field', 'The owner counts as a crew member for staffing. Owner pay comes from profit, not payroll.', true)}
    </div>
    <div class="card"><h3><i data-lucide="handshake"></i>Sales representatives</h3>
      ${field('sales.count', 'Number of sales reps', { max: 30 })}
      ${field('sales.commission', 'Sales commission', { u: '%', max: 40, step: .5, tip: 'Percent of revenue on jobs the reps sell.' })}
      ${field('sales.pctJobs', 'Jobs acquired through sales reps', { u: '%', tip: 'Commission is paid only on this share of revenue, once, however many reps there are.' })}
      ${field('sales.fixed', 'Fixed monthly pay per rep', { u: '$', max: 5000, step: 50, tip: 'Optional base pay per rep for each in-season month.' })}
      ${field('sales.leadsPerRep', 'Leads generated per rep / month', { max: 200 })}
      ${field('sales.closeRate', 'Sales closing rate', { u: '%' })}
    </div>
    <div class="card span2"><h3><i data-lucide="calculator"></i>Payroll results</h3>${out('employees')}</div>
  </div>`;
};
OUT.employees = () => {
  const k = R.costs, om = R.om, emp = R.techCount + R.repCount, sp = S.sales, w = [];
  const repJobs = R.jobs * num(sp.pctJobs) / 100, repCap = R.repCount * num(sp.leadsPerRep) * num(sp.closeRate) / 100;
  const labor = div(k.payroll, R.revenue) * 100;
  if (labor > 60) w.push(alertH('red', `Labor is ${pf(labor, 0)} of revenue. This structure is not financially sustainable.`)); else if (labor > 45) w.push(alertH('yellow', `Labor is ${pf(labor, 0)} of revenue. Most exterior cleaning businesses aim for well under 45%.`));
  if (R.cap.people < R.cap.crews) w.push(alertH('red', `${R.cap.crews} crews need at least ${R.cap.crews} people; you have ${R.cap.people}.`));
  if (R.cap.people === 0) w.push(alertH('red', 'No technicians and the owner is not in the field, so nobody is completing jobs.'));
  if (R.repCount > 0 && repJobs > repCap + 1e-9) w.push(alertH('yellow', `Reps must close ${nf(repJobs, 1)} jobs/month but their leads and close rate produce ${nf(repCap, 1)}.`));
  if (R.unit.c <= 0) w.push(alertH('red', 'Commissions and per-job costs exceed the ticket price: every job loses money.'));
  const t = [['Technician compensation (wages + commission)', k.techComm + k.techHourly], ['Sales commissions', k.salesComm], ['Sales fixed pay', k.salesFixed], ['Employer payroll burden', k.burdenCost], ['Total payroll expenses', k.payroll]];
  return `<div class="grid g2"><div class="table-wrap"><table><thead><tr><th></th><th>Monthly</th><th>Season</th></tr></thead><tbody>
    ${t.map(([a, v]) => `<tr><td>${a}</td><td>${fmt(v)}</td><td>${fmt(v * om)}</td></tr>`).join('')}</tbody></table></div>
    <div class="stats">${stat('Avg earnings / technician / mo', R.techCount ? fmt((k.techComm + k.techHourly) / R.techCount) : '—')}${stat('Avg earnings / rep / mo', R.repCount ? fmt((k.salesComm + k.salesFixed) / R.repCount) : '—')}
    ${stat('Revenue / employee / mo', emp ? fmt(R.revenue / emp) : '—')}${stat('Profit / employee / mo', emp ? fmt(R.month.profit / emp) : '—', cls(R.month.profit))}
    ${stat('Labor % of revenue', pf(labor), labor > 45 ? 'warn-t' : '')}${stat('Jobs required per rep / mo', R.repCount ? nf(repJobs / R.repCount, 1) : '—')}</div></div><div class="mt">${w.join('')}</div>`;
};

PAGES.expenses = () => `${head('Expenses', 'Fixed, per-job and percentage-based costs. Income tax is reserved separately and never counted as an operating cost.', resetBtn('expenses'))}
  <div class="grid g2">
    <div class="card span2"><h3><i data-lucide="building-2"></i>Fixed monthly expenses<button class="btn sm right" data-act="add" data-list="fixed"><i data-lucide="plus"></i>Add</button></h3>
      <div class="table-wrap"><table class="edit-table"><thead><tr><th>Category</th><th>Monthly</th><th>Year-round</th><th></th></tr></thead><tbody>
      ${S.expenses.fixed.map((x, i) => `<tr><td>${text(`expenses.fixed.${i}.name`, 'Expense name')}</td><td>${numBox(`expenses.fixed.${i}.amount`, { u: '$', step: 10, label: 'Monthly amount' })}</td>
        <td><label class="switch" style="justify-content:flex-end"><input type="checkbox" data-path="expenses.fixed.${i}.yearRound" ${x.yearRound ? 'checked' : ''} aria-label="Year-round"></label></td>
        <td><button class="btn ghost sm danger" data-act="del" data-list="fixed" data-i="${i}" aria-label="Remove ${esc(x.name)}"><i data-lucide="trash-2"></i></button></td></tr>`).join('')}</tbody></table></div>
      <p class="note">Year-round expenses are paid all 12 months; the rest only during the ${S.opMonths}-month season. Financing payments are treated as cash outflows (simplified cash-flow view).</p></div>
    <div class="card"><h3><i data-lucide="droplets"></i>Per-job expenses<button class="btn sm right" data-act="add" data-list="variable"><i data-lucide="plus"></i>Add</button></h3>
      <div class="table-wrap"><table class="edit-table"><thead><tr><th>Category</th><th>Per job</th><th>Material ${tipH('Material items are replaced by the service mix material cost when detailed mix mode is on.')}</th><th></th></tr></thead><tbody>
      ${S.expenses.variable.map((x, i) => `<tr><td>${text(`expenses.variable.${i}.name`, 'Expense name')}</td><td>${numBox(`expenses.variable.${i}.amount`, { u: '$', step: 1, small: 1, label: 'Per job amount' })}</td>
        <td><label class="switch" style="justify-content:flex-end"><input type="checkbox" data-path="expenses.variable.${i}.material" ${x.material ? 'checked' : ''} aria-label="Material"></label></td>
        <td><button class="btn ghost sm danger" data-act="del" data-list="variable" data-i="${i}" aria-label="Remove ${esc(x.name)}"><i data-lucide="trash-2"></i></button></td></tr>`).join('')}</tbody></table></div></div>
    <div class="card"><h3><i data-lucide="percent"></i>Percentages & reserves</h3>
      ${field('expenses.processing', 'Payment processing', { u: '%', max: 10, step: .1, tip: 'Card and payment fees as a percent of revenue.' })}
      ${field('expenses.refund', 'Refund & callback reserve', { u: '%', max: 10, step: .1, tip: 'Percent of revenue set aside for refunds and re-dos.' })}
      ${field('expenses.tax', 'Estimated income tax reserve', { u: '%', max: 50, step: .5, tip: 'Set aside from positive operating profit. Shown separately from operating expenses.' })}
      <p class="note">Equipment replacement and emergency reserves are monthly lines in the fixed table.</p></div>
    <div class="card span2"><h3><i data-lucide="calculator"></i>Expense summary</h3>${out('expenses')}</div>
  </div>`;
OUT.expenses = () => {
  const k = R.costs, rowsD = [['Fixed expenses', p => p.cats['Fixed overhead']], ['Variable per-job expenses', p => p.cats['Job materials & variable']], ['Processing & refund reserve', p => p.cats['Processing & reserves']],
    ['Payroll expenses', p => p.cats['Labor & commissions']], ['Marketing expenses', p => p.cats['Marketing']], ['Total operating expenses', p => p.expenses], ['Operating profit', p => p.profit], ['Estimated tax reserve', p => p.tax], ['Estimated owner take-home', p => p.takeHome]];
  const om = R.om, off = 12 - om, items = [
    ...S.expenses.fixed.map(x => [x.name, num(x.amount) * (x.yearRound ? 12 : om)]),
    ...R.varItems.map(x => [x.name, x.amount * R.jobs * om]),
    ['Technician pay', (k.techComm + k.techHourly) * om], ['Sales pay', (k.salesComm + k.salesFixed) * om], ['Payroll burden', k.burdenCost * om],
    ...R.mkt.paid.map(c => [c.name, c.spend * om]), ...R.mkt.other.map(c => [c.name, c.cost * om]), ['Payment processing', k.processing * om], ['Refund reserve', k.refund * om]
  ].filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<div class="grid g2"><div class="table-wrap"><table><thead><tr><th></th><th>Monthly</th><th>Season</th><th>Annual</th></tr></thead><tbody>
    ${rowsD.map(([a, f]) => `<tr><td>${a}</td>${['month', 'season', 'annual'].map(p => `<td class="${cls(f(R[p]))}">${fmt(f(R[p]))}</td>`).join('')}</tr>`).join('')}</tbody></table>
    <p class="note">Annual adds ${off} off-season month(s) of year-round fixed costs (${fmt(k.fixedYearRound * off)}).</p></div>
    <div><div class="stats">${stat('Cost per job', R.jobs ? fmt(R.month.expenses / R.jobs) : '—')}${stat('Expense-to-revenue', pf(div(R.month.expenses, R.revenue) * 100))}${stat('Contribution per job', fmt(R.unit.c), cls(R.unit.c))}</div>
    <h3 class="mt" style="font-size:13px">Largest expenses (annual)</h3>${rows(items.map(([a, v]) => [esc(a), fmt(v)]))}</div></div>`;
};

PAGES.marketing = () => `${head('Marketing & advertising', S.mode === 'manual' ? 'Manual job mode: channel results are informational and do not change total jobs. Ad spend is always counted once as a marketing expense.' : 'Marketing-driven mode: total jobs are the sum of customers from every channel below.', resetBtn('marketing'))}
  <div class="grid g2">
    <div class="card span2" style="max-width:520px">${modeSelect()}</div>
    ${S.marketing.paid.map((c, i) => `<div class="card"><h3><i data-lucide="${i ? 'search' : 'thumbs-up'}"></i>${esc(c.name)}</h3>
      ${field(`marketing.paid.${i}.spend`, 'Monthly ad spend', { u: '$', max: 10000, step: 50, tip: 'Spend per in-season month.' })}
      ${field(`marketing.paid.${i}.cpl`, 'Cost per lead', { u: '$', min: 1, max: 300, tip: 'Average spend to get one lead.' })}
      ${field(`marketing.paid.${i}.close`, 'Lead-to-customer closing rate', { u: '%', step: .5 })}
      ${field(`marketing.paid.${i}.ticket`, 'Average customer ticket', { u: '$', min: 100, max: 2000, step: 10, tip: 'Average first-job value for customers from this channel.' })}
      ${field(`marketing.paid.${i}.targetRoas`, 'Target return on ad spend', { u: 'x', max: 20, step: .5, tip: 'Revenue per $1 of ad spend you consider a success.' })}
      ${out('ch' + i)}</div>`).join('')}
    <div class="card"><h3><i data-lucide="door-open"></i>Other channels</h3>
      <div class="table-wrap"><table class="edit-table"><thead><tr><th>Channel</th><th>Customers / mo</th><th>Monthly cost</th></tr></thead><tbody>
      ${S.marketing.other.map((c, i) => `<tr><td>${esc(c.name)}</td><td>${numBox(`marketing.other.${i}.customers`, { step: 1, small: 1, label: 'Customers' })}</td><td>${numBox(`marketing.other.${i}.cost`, { u: '$', step: 25, small: 1, label: 'Cost' })}</td></tr>`).join('')}</tbody></table></div>
      <p class="note">Door-to-door rep pay is already counted on the Employees page; enter only extra costs here.</p></div>
    <div class="card"><h3><i data-lucide="pie-chart"></i>Summary</h3>${out('mktSummary')}
      <div class="mt">${field('marketing.customerTarget', 'Customer target per channel (monthly)', { max: 200, tip: 'Used for “maximum profitable spend at target” on each paid channel.' })}</div></div>
    <div class="card span2"><h3><i data-lucide="undo-2"></i>Reverse advertising calculator</h3>
      <div class="grid g3">${select('marketing.reverse.channel', 'Channel', S.marketing.paid.map((c, i) => [i, c.name]), '', true)}
        ${select('marketing.reverse.type', 'Desired monthly output', [['customers', 'Additional customers'], ['revenue', 'Ad-generated revenue'], ['contribution', 'Additional contribution profit']])}
        <div class="field"><div class="f-head"><label>Target</label></div>${numBox('marketing.reverse.value', { u: S.marketing.reverse.type === 'customers' ? '' : '$', step: S.marketing.reverse.type === 'customers' ? 1 : 500, label: 'Target value' })}</div></div>
      <div class="mt">${out('reverse')}</div></div>
  </div>`;
const chOut = i => () => {
  const c = R.mkt.paid[i], N = num(S.marketing.customerTarget), cost = c.close > 0 && c.cpl > 0 ? N / c.close * c.cpl : null;
  return `<div class="stats mt">${stat('Leads / mo', nf(c.leads, 1))}${stat('Customers / mo', nf(c.customers, 1))}${stat('Acquisition cost (CAC)', c.customers ? fmt(c.cac) : '—')}
    ${stat('Ad revenue / mo', fmt(c.revenue))}${stat('ROAS', c.spend ? c.roas.toFixed(2) + 'x' : '—', c.spend ? (c.roas >= c.targetRoas ? 'pos' : 'warn-t') : '')}${stat('Contribution after ads', fmt(c.adContribution), cls(c.adContribution))}
    ${stat('Break-even CAC', fmt(c.breakEvenCac))}${stat('Break-even CPL', fmt(c.breakEvenCpl))}${stat(`Max CPL for ${c.targetRoas}x ROAS`, c.targetRoas ? fmt(c.maxCplForRoas) : '—')}</div>
    <p class="note">For ${nf(N)} customers/month: break-even spend is ${fmt(N * c.breakEvenCac)}; at your CPL and close rate it would cost ${cost === null ? '—' : fmt(cost)}${cost !== null ? (cost <= N * c.breakEvenCac ? ' (profitable)' : ' (unprofitable)') : ''}.</p>`;
};
OUT.ch0 = chOut(0); OUT.ch1 = chOut(1);
OUT.mktSummary = () => {
  const m = R.mkt;
  return rows([['Total marketing spend / mo', fmt(m.total)], ['Paid leads / mo', nf(m.leads, 1)], ['Paid customers / mo', nf(m.paidCustomers, 1)],
    ['Blended paid CAC', m.paidCustomers ? fmt(m.paidSpend / m.paidCustomers) : '—'], ['Total jobs / mo (' + (S.mode === 'manual' ? 'manual' : 'from channels') + ')', nf(R.jobs, 1)],
    ...m.sources.map(([n, v]) => [esc(n), nf(v, 1) + ' customers'])]) +
    (m.overAttributed ? alertH('yellow', `Channels add up to ${nf(m.overAttributed, 1)} more customers than your manual job count. No customer is counted twice: jobs stay at ${nf(R.jobs)}.`) : '');
};
OUT.reverse = () => {
  const x = reverseAd(S, R);
  if (x.error) return alertH('red', x.error);
  return `<div class="stats">${stat('Customers needed', nf(x.customers))}${stat('Leads needed', nf(x.leads))}${stat('Required closing rate', pf(x.close * 100))}${stat('Required monthly budget', fmt(x.budget))}
    ${stat('Ad-generated revenue', fmt(x.revenue))}${stat('Contribution after ad cost', fmt(x.contribution), cls(x.contribution))}</div><p class="note">Uses ${esc(x.channel)}'s current CPL, closing rate and ticket. Customers and leads are rounded up.</p>`;
};

const GOAL_RANGE = { seasonalProfit: [500000, 1000], annualProfit: [500000, 1000], monthlyProfit: [60000, 500], revenue: [1000000, 5000], takeHome: [400000, 1000], jobs: [2000, 10], margin: [100, 1] };
PAGES.goals = () => {
  const t = S.goals.type, [max, step] = GOAL_RANGE[t];
  return `${head('Goal planner', 'Reverse-engineers what your goal requires from contribution per job and fixed costs.', resetBtn('goals'))}
  <div class="grid g2">
    <div class="card"><h3><i data-lucide="crosshair"></i>Goal</h3>
      ${select('goals.type', 'Primary goal', Object.entries(GOALS).map(([k, g]) => [k, g.label]))}
      ${field('goals.values.' + t, 'Target', { u: GOALS[t].unit === 'n' ? '' : GOALS[t].unit, max, step, tip: 'Your target for the selected goal.' })}
      <div class="mt">${out('goalStatus')}</div></div>
    <div class="card"><h3><i data-lucide="bar-chart-horizontal"></i>Projected vs required</h3>${out('goalProgress')}</div>
    <div class="card span2"><h3><i data-lucide="list-checks"></i>What the goal requires</h3>${out('goalReq')}</div>
  </div>`;
};
OUT.goalStatus = () => {
  const g = GP, labels = { green: 'Achievable with current resources', yellow: 'Needs better performance or more utilization', red: 'Exceeds capacity or not profitable' };
  return `<span class="badge ${g.status}"><span class="dot ${g.status}" style="margin:0"></span>${labels[g.status]}</span><p>${g.reason}</p>
    <div class="stats">${stat('Target', fu(g.target, g.unit))}${stat('Projected', fu(g.projected, g.unit), cls(g.projected))}${stat(g.gap > 0 ? 'Remaining gap' : 'Ahead by', fu(Math.abs(g.gap), g.unit), g.gap > 0 ? 'warn-t' : 'pos')}${stat('Goal attainment', pf(g.attainment), g.attainment >= 100 ? 'pos' : '')}</div>`;
};
OUT.goalProgress = () => {
  const g = GP; if (!g.req) return alertH('red', g.reason);
  const q = g.req, bar = (label, a, b, f) => { const p = b > 0 ? Math.max(0, a / b * 100) : (a >= b ? 100 : 0); return `<div class="prog"><div class="prog-head"><span>${label}</span><span class="muted">${f(a)} / ${f(b)} · <b style="color:var(--text)">${pf(p, 0)}</b></span></div><div class="bar"><i class="${p >= 100 ? 'done' : ''}" style="width:${Math.min(100, p)}%"></i></div></div>`; };
  return bar(g.label, g.projected, g.target, v => fu(v, g.unit)) + bar('Monthly jobs', R.jobs, q.jobsMonth, v => nf(v, 1)) + bar('Seasonal revenue', R.season.revenue, q.revenueSeason, fmt) +
    bar('Monthly profit', R.month.profit, q.profitMonth, fmt) + (q.leadsMonth !== null ? bar('Monthly paid leads', R.mkt.leads, q.leadsMonth, v => nf(v, 0)) : '') + bar('Crews', R.cap.crews, q.crews || 0, v => nf(v));
};
OUT.goalReq = () => {
  const g = GP; if (!g.req) return alertH('red', g.reason);
  const q = g.req;
  return `<div class="grid g3"><div>${rows([['Required annual revenue', fmt(q.revenueSeason)], ['Required seasonal revenue', fmt(q.revenueSeason)], ['Required monthly revenue', fmt(q.revenueMonth)], ['Required weekly revenue', fmt(q.revenueWeek)], ['Required daily revenue', fmt(q.revenueDay)], ['Required avg ticket at current volume', q.ticketAtCurrent === null ? '—' : fmt(q.ticketAtCurrent)]])}</div>
    <div>${rows([['Required monthly profit', fmt(q.profitMonth), cls(q.profitMonth)], ['Required weekly profit', fmt(q.profitWeek), cls(q.profitWeek)], ['Required daily profit', fmt(q.profitDay), cls(q.profitDay)], ['Required jobs per season', nf(q.jobsSeason)], ['Required jobs per month', nf(q.jobsMonth)], ['Required jobs per week', nf(q.jobsWeek)], ['Required jobs per working day', nf(q.jobsDay, 2)]])}</div>
    <div>${rows([['Required leads per month', q.leadsMonth === null ? '—' : nf(q.leadsMonth)], ['Required leads per week', q.leadsWeek === null ? '—' : nf(q.leadsWeek)], ['Required ad budget / month', q.adBudget === null ? '—' : fmt(q.adBudget)], ['Required sales per rep / month', q.salesPerRep === null ? '—' : nf(q.salesPerRep)], ['Required crews', q.crews === null ? '—' : nf(q.crews)]])}</div></div>
    <p class="note">Job counts and leads are rounded up. Annual revenue equals seasonal revenue (no off-season revenue).
    Lead and ad-budget figures assume the extra jobs come from paid ads at a blended ${fmt(q.cplB)} CPL and ${pf(q.closeB * 100)} close rate (${q.adJobs === null ? 'ads currently cost more than each job contributes, so ads cannot close the gap' : `${nf(q.adJobs)} more ad-acquired jobs/month, including their ad cost`}).</p>`;
};

PAGES.whatif = () => `${head('What If?', 'Each change is simulated on its own with the same engine, ranked by seasonal profit impact. Adding staff or crews never creates customers by itself.')}
  <div class="card">${out('whatif')}</div>`;
OUT.whatif = () => {
  const d = (v, f, invert) => `<td class="${v > 1e-6 ? (invert ? 'neg' : 'pos') : v < -1e-6 ? (invert ? 'pos' : 'neg') : 'muted'}">${v > 1e-6 ? '+' : ''}${f(v)}</td>`;
  return `<div class="table-wrap"><table><thead><tr><th>Change (season)</th><th>Revenue</th><th>Expenses</th><th>Operating profit</th><th>Margin</th><th>Goal attainment</th><th>Capacity / mo</th><th></th></tr></thead><tbody>
    ${whatIfs(S).map(w => `<tr><td><b>${w.label}</b>${w.note ? `<div class="note" style="margin:2px 0 0;white-space:normal;max-width:300px">${w.note}</div>` : ''}</td>${d(w.dRevenue, fmt)}${d(w.dExpenses, fmt, true)}${d(w.dProfit, fmt)}${d(w.dMargin, v => v.toFixed(1) + ' pts')}${d(w.dAttain, v => v.toFixed(1) + ' pts')}${d(w.dCapacity, v => nf(v, 1) + ' jobs')}
      <td><button class="btn sm" data-act="applyWhatIf" data-i="${w.i}">Apply</button></td></tr>`).join('')}</tbody></table></div>`;
};

const CMP = [['Total jobs (season)', r => r.season.jobs, 'n', 1], ['Average ticket', r => r.ticket, '$', 1], ['Revenue (season)', r => r.season.revenue, '$', 1], ['Labor expenses', r => r.costs.payroll * r.om, '$', -1],
  ['Marketing expenses', r => r.costs.marketing * r.om, '$', -1], ['Total expenses', r => r.season.expenses, '$', -1], ['Operating profit', r => r.season.profit, '$', 1], ['Profit margin', r => r.season.margin, '%', 1],
  ['Owner take-home', r => r.season.takeHome, '$', 1], ['Employees', r => r.techCount + r.repCount, 'n', 0], ['Crew utilization', r => r.cap.utilization, '%', 0], ['Goal attainment', (r, g) => g.attainment, '%', 1]];
const compared = () => store.scenarios.filter(x => !store.settings.compare || store.settings.compare.includes(x.id));
PAGES.scenarios = () => `${head('Scenarios', 'Independent sets of assumptions. Changes save automatically; “Save snapshot” stores a restore point.',
  `<button class="btn primary" data-act="scnSave"><i data-lucide="save"></i>Save snapshot</button><button class="btn" data-act="scnNew"><i data-lucide="plus"></i>New scenario</button>
   <button class="btn" data-act="exportJson"><i data-lucide="download"></i>Export JSON</button><button class="btn" data-act="importJson"><i data-lucide="upload"></i>Import JSON</button><input type="file" id="importFile" accept=".json,application/json" hidden>`)}
  <div class="card"><h3><i data-lucide="layers"></i>Your scenarios</h3>
    ${store.scenarios.map(x => `<div class="scn-row"><input type="checkbox" data-act="cmp" data-id="${x.id}" ${compared().includes(x) ? 'checked' : ''} aria-label="Compare ${esc(x.name)}">
      <span class="name">${esc(x.name)} ${x.id === store.activeId ? '<span class="pill">Active</span>' : ''}</span>
      <div class="btns">${x.id !== store.activeId ? `<button class="btn sm" data-act="scnOpen" data-id="${x.id}">Open</button>` : ''}<button class="btn sm ghost" data-act="scnRename" data-id="${x.id}">Rename</button>
      <button class="btn sm ghost" data-act="scnDup" data-id="${x.id}">Duplicate</button><button class="btn sm ghost" data-act="scnRestore" data-id="${x.id}" ${x.saved ? '' : 'disabled'}>Restore snapshot</button>
      <button class="btn sm ghost danger" data-act="scnDelete" data-id="${x.id}" ${store.scenarios.length < 2 ? 'disabled' : ''}>Delete</button></div></div>`).join('')}</div>
  <div class="card mt"><h3><i data-lucide="columns-3"></i>Side-by-side comparison</h3>${out('compare')}<div class="chart-box mt"><canvas id="chCmp"></canvas></div></div>`;
OUT.compare = () => {
  const list = compared().map(x => { const r = compute(x.state); return { x, r, g: goalPlan(x.state, r) }; });
  if (!list.length) return '<p class="muted">Tick scenarios to compare.</p>';
  return `<div class="table-wrap"><table><thead><tr><th>Metric</th>${list.map(l => `<th>${esc(l.x.name)}</th>`).join('')}</tr></thead><tbody>
    ${CMP.map(([label, f, u, dir]) => { const v = list.map(l => f(l.r, l.g)), best = dir ? (dir > 0 ? Math.max(...v) : Math.min(...v)) : null;
      return `<tr><td>${label}</td>${v.map(a => `<td class="${list.length > 1 && dir && a === best ? 'best' : ''} ${a < 0 && u !== 'n' ? 'neg' : ''}">${fu(a, u)}</td>`).join('')}</tr>`; }).join('')}</tbody></table></div>`;
};
CHARTS.scenarios = () => {
  const list = compared().map(x => [x.name, compute(x.state).season]);
  chart('chCmp', 'bar', { labels: list.map(l => l[0]), datasets: [ds('Revenue', list.map(l => l[1].revenue), COLORS[1]), ds('Expenses', list.map(l => l[1].expenses), '#475569'), ds('Operating profit', list.map(l => l[1].profit), COLORS[0])] });
};

PAGES.settings = () => `${head('Settings', 'Company details, health thresholds, exports and resets.')}
  <div class="grid g2">
    <div class="card"><h3><i data-lucide="building"></i>Company (this scenario)</h3>
      <div class="field"><div class="f-head"><label>Company name</label></div>${text('company', 'Company name')}</div>
      <div class="field"><div class="f-head"><label>Location</label></div>${text('location', 'Location')}</div></div>
    <div class="card"><h3><i data-lucide="sliders-horizontal"></i>Health thresholds</h3>
      ${field('$.marginGood', 'Healthy profit margin at or above', { u: '%', tip: 'Green margin indicator threshold.' })}
      ${field('$.marginWarn', 'Caution below this margin', { u: '%', tip: 'Below this the margin indicator turns red.' })}
      ${field('$.utilWarn', 'Capacity warning above', { u: '%', min: 50, tip: 'Crew utilization above this turns yellow; above 100% turns red.' })}</div>
    <div class="card"><h3><i data-lucide="file-down"></i>Export</h3><div class="btns">
      <button class="btn" data-act="csv"><i data-lucide="sheet"></i>Financial summary CSV</button><button class="btn" data-act="print"><i data-lucide="printer"></i>Print summary</button>
      <button class="btn" data-act="exportJson"><i data-lucide="download"></i>Backup JSON</button></div></div>
    <div class="card"><h3><i data-lucide="rotate-ccw"></i>Reset</h3><div class="btns">
      <button class="btn danger" data-act="resetScenario">Reset this scenario to defaults</button><button class="btn danger" data-act="resetAll">Reset everything</button></div>
      <p class="note">Defaults are editable starting estimates for ${esc(defaultState().company)}, not verified financial records.</p></div>
  </div>`;

/* ---------- Charts ---------- */
const charts = {};
const compact = v => (v < 0 ? '-$' : '$') + (Math.abs(v) >= 1000 ? (Math.abs(v) / 1000).toFixed(Math.abs(v) >= 10000 ? 0 : 1) + 'k' : Math.round(Math.abs(v)));
const ds = (label, data, color, extra = {}) => ({ label, data, backgroundColor: color, borderColor: color, borderRadius: 6, maxBarThickness: 30, ...extra });
function chart(id, type, data, o = {}) {
  const el = document.getElementById(id); if (!el || !window.Chart) return;
  const c = charts[id];
  if (c && c.canvas === el) {
    c.data.labels = data.labels;
    data.datasets.forEach((d, i) => { if (c.data.datasets[i]) Object.assign(c.data.datasets[i], d); else c.data.datasets.push(d); });
    c.data.datasets.length = data.datasets.length;
    c.update(); return;
  }
  if (c) c.destroy();
  const money = o.money !== false, unit = o.unit || (money ? '$' : 'n'), f = v => fu(v, unit);
  const options = { responsive: true, maintainAspectRatio: false, animation: { duration: 450 }, indexAxis: o.indexAxis || 'x',
    plugins: { legend: { display: true, position: type === 'doughnut' && innerWidth > 700 ? 'right' : 'top', labels: { boxWidth: 10, boxHeight: 10, usePointStyle: true, pointStyle: 'rectRounded', padding: 12 }, ...(o.plugins?.legend || {}) },
      tooltip: { backgroundColor: '#1E2533', borderColor: 'rgba(148,163,184,.25)', borderWidth: 1, padding: 10, callbacks: { label: ctx => {
        const v = typeof ctx.parsed === 'number' ? ctx.parsed : (ctx.chart.options.indexAxis === 'y' ? ctx.parsed.x : ctx.parsed.y);
        return ` ${type === 'doughnut' ? ctx.label : ctx.dataset.label}: ${f(v)}`; } } } } };
  if (type === 'doughnut') options.cutout = '66%';
  else { const vAxis = { ticks: { callback: v => unit === '$' ? compact(v) : unit === '%' ? v + '%' : v } }, cAxis = { grid: { display: false } };
    options.scales = options.indexAxis === 'y' ? { x: vAxis, y: cAxis } : { x: cAxis, y: vAxis }; }
  charts[id] = new Chart(el, { type, data, options });
}
if (window.Chart) Object.assign(Chart.defaults, { color: '#94A3B8', borderColor: 'rgba(148,163,184,.1)' }), Chart.defaults.font.family = 'Inter, system-ui, sans-serif';

/* ---------- Render ---------- */
function kpiAnimate(el) {
  const k = KPIS.find(x => x[0] === el.dataset.kpi), to = k[3](R[per()]), f = k[4];
  if (to === null || !Number.isFinite(to)) { el.textContent = f(to); el._v = undefined; return; }
  const from = el._v ?? 0, t0 = performance.now(); el._v = to; cancelAnimationFrame(el._raf);
  const step = now => { const p = Math.min(1, (now - t0) / 450), e = 1 - Math.pow(1 - p, 3); el.textContent = f(from + (to - from) * e); el.classList.toggle('neg', to < 0); if (p < 1) el._raf = requestAnimationFrame(step); };
  el._raf = requestAnimationFrame(step);
}
const icons = () => window.lucide && lucide.createIcons();
function refresh() {
  R = compute(S); GP = goalPlan(S, R);
  document.querySelectorAll('[data-out]').forEach(el => { el.innerHTML = OUT[el.dataset.out](); });
  document.querySelectorAll('[data-kpi]').forEach(kpiAnimate);
  if (CHARTS[page]) CHARTS[page]();
  icons(); save();
}
function render() {
  if (!PAGES[page]) page = 'overview';
  $('#view').innerHTML = PAGES[page]();
  $('#nav').innerHTML = NAV.map(([k, l, i]) => `<a href="#${k}" class="${k === page ? 'active' : ''}" ${k === page ? 'aria-current="page"' : ''}><i data-lucide="${i}"></i><span>${l}</span></a>`).join('');
  $('#scenarioSelect').innerHTML = store.scenarios.map(x => `<option value="${x.id}" ${x.id === store.activeId ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $('#periodSeg').innerHTML = Object.entries(PERIODS).map(([k, l]) => `<button data-period="${k}" class="${k === per() ? 'on' : ''}" aria-pressed="${k === per()}">${l}</button>`).join('');
  document.body.classList.toggle('collapsed', !!store.settings.collapsed);
  refresh();
}
function switchTo(id) { store.activeId = id; S = active().state; render(); }

/* ---------- Events ---------- */
document.addEventListener('input', e => {
  const el = e.target, path = el.dataset.path; if (!path) return;
  if (el.type === 'checkbox') set(path, el.checked);
  else if (el.tagName === 'SELECT') set(path, 'num' in el.dataset ? num(el.value) : el.value);
  else if ('str' in el.dataset) set(path, el.value);
  else {
    let v = parseFloat(el.value); if (!Number.isFinite(v)) return;
    const min = parseFloat(el.min), max = el.type === 'number' ? parseFloat(el.max) : NaN;
    if (Number.isFinite(min) && v < min) v = min;
    if (Number.isFinite(max) && v > max) v = max;
    set(path, v);
    el.closest('.f-row')?.querySelectorAll('[data-path]').forEach(o => {
      if (o === el) { if (o.type === 'range') o.style.setProperty('--p', pctOf(v, +o.min, +o.max) + '%'); return; }
      if (o.type === 'range') { o.value = Math.min(v, +o.max); o.style.setProperty('--p', pctOf(v, +o.min, +o.max) + '%'); } else o.value = r2(v);
    });
  }
  'rerender' in el.dataset ? render() : refresh();
});
document.addEventListener('change', e => { const el = e.target; if (el.type === 'number' && el.dataset.path) el.value = r2(get(el.dataset.path)); });
document.addEventListener('click', e => {
  const p = e.target.closest('[data-period]'); if (p) { store.settings.period = p.dataset.period; render(); return; }
  const b = e.target.closest('[data-act]'); if (!b) return;
  const act = b.dataset.act, sc = store.scenarios.find(x => x.id === b.dataset.id);
  const A = {
    resetSection: () => { if (confirm('Reset this section to default values?')) { const d = defaultState(); SECTIONS[b.dataset.sec].forEach(k => { S[k] = d[k]; }); render(); } },
    resetScenario: () => { if (confirm('Reset all assumptions in this scenario to defaults?')) { active().state = S = defaultState(); render(); } },
    resetAll: () => { if (confirm('Delete all scenarios and settings and start over?')) { store = fresh(); S = active().state; render(); } },
    add: () => { S.expenses[b.dataset.list].push(b.dataset.list === 'fixed' ? { id: uid(), name: 'Custom expense', amount: 0, yearRound: false } : { id: uid(), name: 'Custom per-job cost', amount: 0, material: false }); render(); },
    del: () => { S.expenses[b.dataset.list].splice(+b.dataset.i, 1); render(); },
    normalize: () => { const t = S.mix.services.reduce((a, x) => a + num(x.pct), 0); if (!t) return alert('Enter at least one service percentage first.'); S.mix.services.forEach(x => { x.pct = num(x.pct) / t * 100; }); render(); },
    applyWhatIf: () => { const w = whatIfs(S).find(x => x.i === +b.dataset.i); if (confirm(`Apply "${w.label}" to the active scenario? Use Scenarios → Save snapshot first if you want a restore point.`)) { active().state = S = applyWhatIf(S, +b.dataset.i); render(); } },
    csv: exportCsv,
    print: () => { if (page !== 'overview') location.hash = '#overview'; setTimeout(() => window.print(), 600); },
    scnOpen: () => switchTo(sc.id),
    scnRename: () => { const n = prompt('Scenario name', sc.name); if (n && n.trim()) { sc.name = n.trim().slice(0, 60); render(); } },
    scnDup: () => { const c = { id: uid(), name: sc.name + ' copy', state: clone(sc.state), saved: clone(sc.state) }; store.scenarios.splice(store.scenarios.indexOf(sc) + 1, 0, c); render(); },
    scnRestore: () => { if (confirm(`Restore "${sc.name}" to its last saved snapshot? Current changes will be lost.`)) { sc.state = clone(sc.saved); if (sc.id === store.activeId) S = sc.state; render(); } },
    scnDelete: () => { if (confirm(`Delete "${sc.name}"?`)) { store.scenarios = store.scenarios.filter(x => x !== sc); if (sc.id === store.activeId) store.activeId = store.scenarios[0].id; S = active().state; render(); } },
    scnSave: () => { active().saved = clone(S); render(); alert(`Snapshot saved for "${active().name}".`); },
    scnNew: () => { const n = prompt('New scenario name', 'Custom scenario'); if (n && n.trim()) { const c = { id: uid(), name: n.trim().slice(0, 60), state: defaultState() }; c.saved = clone(c.state); store.scenarios.push(c); switchTo(c.id); } },
    exportJson: () => download('pink-lizard-scenarios.json', JSON.stringify(store, null, 2), 'application/json'),
    importJson: () => $('#importFile').click(),
    cmp: () => { const ids = compared().map(x => x.id), on = b.checked; store.settings.compare = on ? [...ids, b.dataset.id] : ids.filter(i => i !== b.dataset.id); refresh(); }
  };
  if (A[act]) A[act]();
});
document.addEventListener('change', e => {
  if (e.target.id !== 'importFile' || !e.target.files[0]) return;
  e.target.files[0].text().then(t => {
    let d; try { d = normalize(JSON.parse(t)); } catch (err) { d = null; }
    if (!d) return alert('That file is not a valid Pink Lizard backup.');
    if (confirm(`Import ${d.scenarios.length} scenario(s)? This replaces your current scenarios.`)) { store = d; S = active().state; render(); }
  });
});
$('#scenarioSelect').addEventListener('change', e => switchTo(e.target.value));
$('#collapseBtn').addEventListener('click', () => { store.settings.collapsed = !store.settings.collapsed; document.body.classList.toggle('collapsed', store.settings.collapsed); save(); });
$('#menuBtn').addEventListener('click', () => document.body.classList.add('nav-open'));
$('#scrim').addEventListener('click', () => document.body.classList.remove('nav-open'));
addEventListener('hashchange', () => { page = location.hash.slice(1) || 'overview'; document.body.classList.remove('nav-open'); render(); $('#view').focus({ preventScroll: true }); scrollTo(0, 0); });

function download(name, content, type) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([content], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function exportCsv() {
  const P = ['week', 'month', 'season', 'annual'], q = v => `"${String(v).replace(/"/g, '""')}"`, n2 = v => Number.isFinite(v) ? v.toFixed(2) : '';
  const lines = [['Pink Lizard financial summary (estimates)', active().name], [], ['Metric', 'Weekly', 'Monthly', 'Seasonal', 'Annual'],
    ...[['Revenue', 'revenue'], ['Total expenses', 'expenses'], ['Operating profit', 'profit'], ['Profit margin %', 'margin'], ['Estimated tax reserve', 'tax'], ['Owner take-home', 'takeHome'], ['Completed jobs', 'jobs'], ['Break-even jobs', 'breakEven']]
      .map(([l, k]) => [l, ...P.map(p => n2(R[p][k] ?? NaN))]),
    ...Object.keys(R.month.cats).map(k => [k, ...P.map(p => n2(R[p].cats[k]))]),
    [], ['Average ticket', n2(R.ticket)], ['Contribution per job', n2(R.unit.c)], ['Capacity jobs/month', n2(R.cap.capacity)], ['Crew utilization %', n2(R.cap.utilization)],
    [GP.label + ' target', n2(GP.target)], ['Projected', n2(GP.projected)], ['Goal attainment %', n2(GP.attainment)]];
  download(`pink-lizard-summary-${active().name.replace(/\W+/g, '-')}.csv`, lines.map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}

/* ---------- Boot ---------- */
store = load(); S = active().state;
page = location.hash.slice(1) || 'overview';
render();
