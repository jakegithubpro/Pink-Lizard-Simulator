// Engine self-check: node tests.js
const C = require('./calculations.js');
const assert = require('assert');
const close = (a, b, msg) => assert(Math.abs(a - b) < 0.01, `${msg}: ${a} vs ${b}`);
const s = C.defaultState(), r = C.compute(s);

// Defaults by hand: 40 jobs x $550; rates 2% fees + (20% tech + 10%x30% sales) x 1.12 burden; $55/job; $600 fixed + $1,000 ads
close(r.revenue, 22000, 'revenue');
close(r.rates.revRate, 0.02 + 0.23 * 1.12, 'revenue-based rate');
close(r.costs.techComm, 22000 * 0.2, 'shared pool commission ignores headcount');
close(r.costs.marketing, 1000, 'marketing once');
close(r.month.profit, 40 * (550 * (1 - r.rates.revRate) - 55) - 1600, 'profit = jobs*contribution - fixed');
close(r.month.expenses, 22000 - r.month.profit, 'expenses');
close(r.season.profit, r.month.profit * 8, 'season');
close(r.annual.profit, r.season.profit - 350 * 4, 'annual adds off-season year-round fixed');
close(r.season.tax, r.season.profit * 0.25, 'tax');
assert(!('tax' in r.costs), 'tax kept out of operating costs');

// Marketing-driven mode counts ad spend once and jobs from channels
const m = C.clone(s); m.mode = 'marketing';
const rm = C.compute(m);
close(rm.jobs, 1000 / 30 * 0.35 + 24, 'channel jobs');
close(rm.costs.marketing, 1000, 'marketing once (marketing mode)');

// Individual pool scales by techs per crew; hiring under shared pool changes nothing
const ind = C.clone(s); ind.tech.pool = 'individual'; ind.tech.count = 2;
close(C.compute(ind).costs.techComm, 22000 * 0.2 * 2, 'individual commission');
const sh = C.clone(s); sh.tech.count = 3;
close(C.compute(sh).costs.techComm, 22000 * 0.2, 'shared commission with 3 techs');

// Goals: applying the required jobs meets every goal type
for (const type of Object.keys(C.GOALS)) {
  const g = C.clone(s); g.goals.type = type;
  const plan = C.goalPlan(g, C.compute(g));
  assert(plan.J !== null, type + ' solvable');
  g.ops.jobs = plan.req.jobsMonth;
  const after = C.goalPlan(g, C.compute(g));
  assert(after.projected >= plan.target - 0.01, `${type} met after applying (${after.projected} vs ${plan.target})`);
  g.ops.jobs = plan.req.jobsMonth - 1;
  assert(C.goalPlan(g, C.compute(g)).projected < plan.target, `${type}: one fewer job misses`);
}
// Required ticket at current volume hits the profit goal
const t = C.clone(s); const tp = C.goalPlan(t, C.compute(t)); t.ops.ticket = tp.req.ticketAtCurrent; t.marketing.paid.forEach(p => p.ticket = tp.req.ticketAtCurrent);
close(C.compute(t).season.profit, 100000, 'required ticket');
// Ad path: extra ad-bought jobs plus their spend close the gap
const a = C.clone(s); const ap = C.goalPlan(a, C.compute(a));
a.ops.jobs += ap.req.adJobs; a.marketing.paid[0].spend = ap.req.adBudget;
assert(C.compute(a).season.profit >= 100000 - 0.01, 'ad path meets goal');

// Edge cases: zero jobs, negative contribution, impossible margin, no NaN
const z = C.clone(s); z.ops.jobs = 0; const rz = C.compute(z);
assert(rz.month.profit < 0 && Number.isFinite(rz.month.margin) && Number.isFinite(rz.pph), 'zero jobs safe');
const neg = C.clone(s); neg.ops.ticket = 50; assert.strictEqual(C.goalPlan(neg, C.compute(neg)).J, null, 'negative contribution');
const mg = C.clone(s); mg.goals.type = 'margin'; mg.goals.values.margin = 90; assert.strictEqual(C.goalPlan(mg, C.compute(mg)).status, 'red', 'impossible margin');
const blank = C.clone(s); blank.marketing.paid.forEach(p => { p.spend = 0; p.cpl = 0; p.close = 0; }); blank.ops.crews = 0; blank.ops.daysPerWeek = 0;
const rb = C.compute(blank);
assert(!JSON.stringify(rb).match(/NaN|Infinity|null,"capPerCrew"/), 'no NaN/Infinity');
C.goalPlan(blank, rb); C.whatIfs(blank);

// Capacity: 5 days*52/12 - 2 weather = 19.67 days * 8h / 3.5h
close(r.cap.capacity, (5 * 52 / 12 - 2) * 8 / 3.5, 'capacity');
// Service mix replaces material-flagged costs (chemicals, surfactants, misc) instead of adding to them
const mx = C.clone(s); mx.mix.enabled = true; const rx = C.compute(mx);
close(rx.varPerJob, 15 + 10 + rx.mixMaterial, 'no material double count');

const w = C.whatIfs(s); assert(w[0].dProfit >= w[w.length - 1].dProfit, 'ranked');
console.log('All engine checks passed. Season profit', C.fmt(r.season.profit), '| goal', C.goalPlan(s, r).status);
