/* Pink Lizard financial engine: every number in the app comes from compute(). */
(function (root) {
  'use strict';
  const WPM = 52 / 12; // average weeks per month
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const num = v => { const x = parseFloat(v); return Number.isFinite(x) ? x : 0; };
  const pos = v => Math.max(0, num(v));
  const pct = v => Math.min(100, pos(v)) / 100;
  const div = (a, b) => { const x = a / b; return b && Number.isFinite(x) ? x : 0; };
  const ceil = x => Math.ceil(x - 1e-9);
  const sum = (arr, f) => arr.reduce((t, x) => t + f(x), 0);
  const uid = () => Math.random().toString(36).slice(2, 9);
  const clone = o => JSON.parse(JSON.stringify(o));

  function defaultState() {
    const fx = (name, amount, yearRound) => ({ id: uid(), name, amount, yearRound });
    const vx = (name, amount, material) => ({ id: uid(), name, amount, material });
    const sv = (name, pct, price, hours, material) => ({ name, pct, price, hours, material });
    return {
      company: 'Pink Lizard Power Washing', location: 'Central Massachusetts',
      seasonStart: 2, opMonths: 8, mode: 'manual',
      ops: { jobs: 40, ticket: 550, daysPerWeek: 5, hoursPerDay: 8, jobHours: 3, travelMin: 30, weatherDays: 2, crews: 1 },
      mix: { enabled: false, services: [
        sv('House washing', 45, 550, 3, 25), sv('Roof soft washing', 10, 900, 4, 60),
        sv('Window cleaning', 10, 350, 3, 10), sv('Driveway & concrete', 20, 300, 2, 20),
        sv('Deck & fence', 10, 450, 3, 25), sv('Christmas lights', 0, 1200, 5, 150), sv('Other services', 5, 250, 2, 10)] },
      tech: { count: 1, model: 'commission', pool: 'shared', commission: 20, wage: 20, paidHours: 40, burden: 12, pctJobs: 100, ownerField: true },
      sales: { count: 2, commission: 10, pctJobs: 30, fixed: 0, leadsPerRep: 20, closeRate: 30 },
      expenses: {
        fixed: [fx('Business insurance', 150, true), fx('Commercial vehicle insurance', 200, true), fx('Truck payments', 0, true),
          fx('Trailer payments', 0, true), fx('Equipment financing', 0, true), fx('Storage / warehouse', 0, false),
          fx('CRM & software', 100, false), fx('Phone & internet', 0, false), fx('Accounting & admin', 0, false),
          fx('Equipment replacement reserve', 0, false), fx('Emergency expense reserve', 0, false), fx('Other recurring', 150, false)],
        variable: [vx('Sodium hypochlorite & chemicals', 25, true), vx('Surfactants & supplies', 0, true), vx('Fuel', 15, false),
          vx('Equipment maintenance reserve', 10, false), vx('Replacement parts', 0, false), vx('Water', 0, false), vx('Miscellaneous materials', 5, true)],
        processing: 2, refund: 0, tax: 25
      },
      marketing: {
        paid: [
          { name: 'Facebook & Instagram Ads', spend: 1000, cpl: 30, close: 35, ticket: 550, targetRoas: 5 },
          { name: 'Google Ads', spend: 0, cpl: 50, close: 30, ticket: 550, targetRoas: 5 }],
        other: [
          { name: 'Door-to-door sales', customers: 12, cost: 0 }, { name: 'Yard signs', customers: 2, cost: 0 },
          { name: 'Organic & referral', customers: 10, cost: 0 }, { name: 'Other marketing', customers: 0, cost: 0 }],
        customerTarget: 30, reverse: { channel: 0, type: 'customers', value: 30 }
      },
      goals: { type: 'seasonalProfit', values: { seasonalProfit: 100000, annualProfit: 100000, monthlyProfit: 12500, revenue: 250000, takeHome: 75000, jobs: 400, margin: 50 } }
    };
  }

  // Monthly figures are for an average in-season month.
  function compute(s) {
    const o = s.ops, t = s.tech, sr = s.sales, e = s.expenses, m = s.marketing;
    const om = Math.min(12, Math.max(1, Math.round(num(s.opMonths)) || 1));

    // Service mix: weighted ticket, duration and material cost replace the simple values.
    let ticketBase = pos(o.ticket), jobHours = pos(o.jobHours), mixMaterial = 0, mixTotal = 0;
    const mixOn = !!(s.mix && s.mix.enabled);
    if (mixOn) {
      mixTotal = sum(s.mix.services, x => pos(x.pct));
      if (mixTotal > 0) {
        const w = x => pos(x.pct) / mixTotal;
        ticketBase = sum(s.mix.services, x => w(x) * pos(x.price));
        jobHours = sum(s.mix.services, x => w(x) * pos(x.hours));
        mixMaterial = sum(s.mix.services, x => w(x) * pos(x.material));
      }
    }
    // Material-flagged per-job costs are replaced by the mix's material cost (no double count).
    const varItems = e.variable.map(i => ({ name: i.name, amount: mixOn && i.material ? 0 : pos(i.amount) }));
    if (mixOn) varItems.push({ name: 'Service mix materials', amount: mixMaterial });
    const varPerJob = sum(varItems, i => i.amount);

    // Revenue-based rates. Shared pool: commission% of tech-job revenue once.
    // Individual: each technician on the job earns the rate, so it scales by technicians per crew.
    const techCount = Math.round(pos(t.count)), repCount = Math.round(pos(sr.count)), crews = Math.max(1, Math.round(pos(o.crews)) || 1);
    const techShare = techCount > 0 ? pct(t.pctJobs) : 0;
    const techsPerCrew = techCount > 0 ? Math.max(1, techCount / crews) : 0;
    const techCommRate = t.model === 'hourly' ? 0 : pct(t.commission) * techShare * (t.pool === 'individual' ? techsPerCrew : 1);
    const salesCommRate = repCount > 0 ? pct(sr.commission) * pct(sr.pctJobs) : 0;
    const burden = pos(t.burden) / 100;
    const procRate = pct(e.processing), refundRate = pct(e.refund);
    const revRate = procRate + refundRate + (techCommRate + salesCommRate) * (1 + burden);

    // Marketing channels
    const paid = m.paid.map(ch => {
      const spend = pos(ch.spend), cpl = pos(ch.cpl), close = pct(ch.close), ticket = pos(ch.ticket);
      const leads = div(spend, cpl), customers = leads * close, revenue = customers * ticket;
      const contribPerCust = ticket * (1 - revRate) - varPerJob;
      return {
        name: ch.name, spend, cpl, close, ticket, targetRoas: pos(ch.targetRoas), leads, customers, revenue,
        cac: div(spend, customers), roas: div(revenue, spend), contribPerCust,
        adContribution: customers * contribPerCust - spend,
        breakEvenCac: Math.max(0, contribPerCust), breakEvenCpl: Math.max(0, contribPerCust) * close,
        maxCplForRoas: div(ticket * close, pos(ch.targetRoas))
      };
    });
    const other = m.other.map(ch => ({ name: ch.name, customers: pos(ch.customers), cost: pos(ch.cost) }));
    const paidSpend = sum(paid, c => c.spend), otherCost = sum(other, c => c.cost);
    const marketing = paidSpend + otherCost; // counted exactly once below
    const mkt = { paid, other, paidSpend, otherCost, total: marketing, leads: sum(paid, c => c.leads), paidCustomers: sum(paid, c => c.customers) };

    let jobs, revenue;
    if (s.mode === 'marketing') {
      jobs = mkt.paidCustomers + sum(other, c => c.customers);
      revenue = sum(paid, c => c.revenue) + sum(other, c => c.customers) * ticketBase;
    } else {
      jobs = pos(o.jobs);
      revenue = jobs * ticketBase;
    }
    const ticket = jobs > 0 ? revenue / jobs : ticketBase;
    // Acquisition sources: in manual mode channels only describe the user's job total.
    const attributed = mkt.paidCustomers + sum(other, c => c.customers);
    mkt.sources = [...paid.map(c => [c.name, c.customers]), ...other.map(c => [c.name, c.customers])];
    if (s.mode !== 'marketing' && jobs > attributed) mkt.sources.push(['Unattributed', jobs - attributed]);
    mkt.overAttributed = s.mode !== 'marketing' && attributed > jobs + 1e-9 ? attributed - jobs : 0;

    // Monthly costs (in season)
    const techComm = revenue * techCommRate, salesComm = revenue * salesCommRate;
    const techHourly = t.model === 'commission' ? 0 : techCount * pos(t.wage) * pos(t.paidHours) * WPM;
    const salesFixed = repCount * pos(sr.fixed);
    const burdenCost = (techComm + salesComm + techHourly + salesFixed) * burden;
    const payroll = techComm + salesComm + techHourly + salesFixed + burdenCost;
    const processing = revenue * procRate, refund = revenue * refundRate;
    const variable = jobs * varPerJob;
    const fixedSeasonOnly = sum(e.fixed.filter(i => !i.yearRound), i => pos(i.amount));
    const fixedYearRound = sum(e.fixed.filter(i => i.yearRound), i => pos(i.amount));
    const fixed = fixedSeasonOnly + fixedYearRound;
    const expensesM = variable + processing + refund + payroll + fixed + marketing;
    const profitM = revenue - expensesM;
    const F = fixed + (techHourly + salesFixed) * (1 + burden) + marketing; // costs that don't scale per job
    const c = ticket * (1 - revRate) - varPerJob; // contribution per job
    const offFixed = fixedYearRound * (12 - om);
    const tax = pct(e.tax);

    const catsM = { 'Labor & commissions': payroll, 'Marketing': marketing, 'Fixed overhead': fixed, 'Job materials & variable': variable, 'Processing & reserves': processing + refund };
    const period = (k, extraFixed, fixedTotal) => {
      const rev = revenue * k, exp = expensesM * k + extraFixed, profit = rev - exp, taxR = Math.max(0, profit) * tax;
      const cats = {}; for (const key in catsM) cats[key] = catsM[key] * k; cats['Fixed overhead'] += extraFixed;
      return { revenue: rev, expenses: exp, profit, margin: div(profit, rev) * 100, tax: taxR, takeHome: profit - taxR, jobs: jobs * k, cats,
        breakEven: c > 0 ? ceil(fixedTotal / c) : null };
    };

    // Capacity
    const daysPerWeek = Math.min(7, pos(o.daysPerWeek)), hoursPerDay = Math.min(24, pos(o.hoursPerDay));
    const workingDays = Math.max(0, daysPerWeek * WPM - pos(o.weatherDays));
    const hpj = jobHours + pos(o.travelMin) / 60;
    const capPerCrew = hpj > 0 ? workingDays * hoursPerDay / hpj : 0;
    const capacity = capPerCrew * crews;
    const people = techCount + (t.ownerField ? 1 : 0);
    const cap = {
      workingDays, hpj, capacity, capPerCrew, crews, people, utilization: div(jobs, capacity) * 100,
      unused: Math.max(0, capacity - jobs), over: Math.max(0, jobs - capacity),
      achievableJobs: Math.min(jobs, capacity), achievableRevenue: Math.min(jobs, capacity) * ticket,
      jobsPerDay: div(jobs, workingDays), jobsPerWeek: jobs / WPM,
      crewsNeeded: capPerCrew > 0 ? ceil(jobs / capPerCrew) : null,
      daysPerWeekNeeded: crews * hoursPerDay > 0 ? (jobs * hpj / (crews * hoursPerDay) + pos(o.weatherDays)) / WPM : null,
      hoursPerDayNeeded: crews * workingDays > 0 ? jobs * hpj / (crews * workingDays) : null
    };

    const r = {
      om, mixOn, mixTotal, mixMaterial, jobHours, ticketBase, ticket, jobs, revenue, varItems, varPerJob,
      rates: { techCommRate, salesCommRate, burden, procRate, refundRate, revRate, techsPerCrew },
      unit: { c, F, offFixed, tax },
      costs: { techComm, salesComm, techHourly, salesFixed, burdenCost, payroll, processing, refund, variable, fixed, fixedSeasonOnly, fixedYearRound, marketing, expenses: expensesM },
      techComp: (techComm + techHourly) * (1 + burden), repComp: (salesComm + salesFixed) * (1 + burden),
      mkt, cap, techCount, repCount,
      week: period(1 / WPM, 0, F / WPM), month: period(1, 0, F),
      season: period(om, 0, F * om), annual: period(om, offFixed, F * om + offFixed),
      pph: div(profitM, jobs * hpj)
    };
    // Calendar months (Jan..Dec): in-season months are identical, off-season carries year-round fixed costs.
    r.calendar = MONTHS.map((name, i) => {
      const inSeason = (i - num(s.seasonStart) + 12) % 12 < om;
      return inSeason ? { name, inSeason, revenue, expenses: expensesM, profit: profitM } : { name, inSeason, revenue: 0, expenses: fixedYearRound, profit: -fixedYearRound };
    });
    return r;
  }

  const GOALS = {
    seasonalProfit: { label: 'Seasonal operating profit', unit: '$', get: r => r.season.profit },
    annualProfit: { label: 'Annual operating profit', unit: '$', get: r => r.annual.profit },
    monthlyProfit: { label: 'Monthly operating profit', unit: '$', get: r => r.month.profit },
    revenue: { label: 'Seasonal revenue', unit: '$', get: r => r.season.revenue },
    takeHome: { label: 'Owner take-home (season, after tax reserve)', unit: '$', get: r => r.season.takeHome },
    jobs: { label: 'Completed jobs per season', unit: 'n', get: r => r.season.jobs },
    margin: { label: 'Profit margin', unit: '%', get: r => r.season.margin }
  };

  // Reverse-engineers the monthly job count J that meets the goal, using contribution margin and fixed costs.
  function goalPlan(s, r) {
    const type = GOALS[s.goals.type] ? s.goals.type : 'seasonalProfit';
    const target = num(s.goals.values[type]);
    const { c, F, offFixed, tax } = r.unit, om = r.om, ticket = r.ticket, cap = r.cap;
    const projected = GOALS[type].get(r);
    let J = null, reason = '', Pm = null;
    if (type === 'seasonalProfit') Pm = target / om;
    else if (type === 'annualProfit') Pm = (target + offFixed) / om;
    else if (type === 'monthlyProfit') Pm = target;
    else if (type === 'takeHome') Pm = (target > 0 ? target / (1 - tax) : target) / om;
    if (Pm !== null) {
      if (c <= 0) reason = `Each job loses ${fmt(-c)} after variable costs, commissions and fees, so more jobs cannot produce profit. Raise prices or cut per-job costs.`;
      else J = Math.max(0, (Pm + F) / c);
    } else if (type === 'revenue') {
      if (ticket <= 0) reason = 'Average ticket is $0, so no job volume produces revenue.'; else J = Math.max(0, target / om / ticket);
    } else if (type === 'jobs') J = Math.max(0, target / om);
    else if (type === 'margin') {
      const denom = c - (target / 100) * ticket;
      if (ticket <= 0) reason = 'Average ticket is $0.';
      else if (denom <= 0) reason = `A ${target}% margin is above your contribution margin of ${(div(c, ticket) * 100).toFixed(1)}% per job, so it cannot be reached at any volume. Lower per-job costs or raise prices.`;
      else J = F / denom;
    }
    const out = { type, label: GOALS[type].label, unit: GOALS[type].unit, target, projected, gap: target - projected, attainment: target > 0 ? projected / target * 100 : (projected >= target ? 100 : 0), J, reason };
    if (J === null) { out.status = 'red'; return out; }

    const Jc = ceil(J), wd = cap.workingDays, hoursPerDay = pos(s.ops.hoursPerDay);
    const profitAtJ = J * c - F;
    out.req = {
      jobsMonth: Jc, jobsSeason: ceil(J * om), jobsWeek: ceil(J / WPM), jobsDay: div(J, wd),
      revenueMonth: J * ticket, revenueSeason: J * ticket * om, revenueWeek: J * ticket / WPM, revenueDay: div(J * ticket, wd),
      profitMonth: profitAtJ, profitWeek: profitAtJ / WPM, profitDay: div(profitAtJ, wd),
      crews: wd * hoursPerDay > 0 ? Math.max(1, ceil(J * cap.hpj / (wd * hoursPerDay))) : null,
      salesPerRep: r.repCount > 0 ? ceil(Jc * pct(s.sales.pctJobs) / r.repCount) : null,
      ticketAtCurrent: r.jobs > 0 && 1 - r.rates.revRate > 0 ? ((profitAtJ + F) / r.jobs + r.varPerJob) / (1 - r.rates.revRate) : null
    };
    // Paid-ad path: extra jobs bought with ads also carry their acquisition cost.
    const p = r.mkt;
    const closeB = p.leads > 0 ? div(p.paidCustomers, p.leads) : pct(s.marketing.paid[0].close);
    const cplB = p.leads > 0 ? div(p.paidSpend, p.leads) : pos(s.marketing.paid[0].cpl);
    const cacB = div(cplB, closeB);
    const profitGoal = Pm !== null;
    const gapM = profitAtJ - r.month.profit;
    let adJobs = Math.max(0, Jc - ceil(r.jobs));
    if (profitGoal) adJobs = gapM <= 0 ? 0 : (c - cacB > 0 ? ceil(gapM / (c - cacB)) : null);
    const extraLeads = adJobs === null || closeB <= 0 ? null : ceil(adJobs / closeB);
    Object.assign(out.req, {
      adJobs, cacB, closeB, cplB,
      leadsMonth: extraLeads === null ? null : ceil(p.leads) + extraLeads,
      leadsWeek: extraLeads === null ? null : ceil((ceil(p.leads) + extraLeads) / WPM),
      adBudget: extraLeads === null ? null : p.paidSpend + extraLeads * cplB
    });
    const meets = projected >= target - 1e-9;
    if (Jc > cap.capacity + 1e-9) {
      out.status = 'red';
      out.reason = `It needs ${Jc} jobs/month but current capacity is ${Math.floor(cap.capacity)} jobs/month. You need ${out.req.crews ?? '—'} crew(s) (you have ${cap.crews}), more working days or hours, or a higher ticket.`;
    } else if (meets && r.jobs <= cap.capacity + 1e-9) {
      out.status = 'green';
      out.reason = `Your current projection meets the goal using ${cap.utilization.toFixed(0)}% of capacity.`;
    } else if (meets) {
      out.status = 'yellow';
      out.reason = `The projection meets the goal, but projected jobs exceed capacity. The goal needs only ${Jc} jobs/month, which fits your capacity.`;
    } else {
      out.status = 'yellow';
      out.reason = `It needs ${Jc} jobs/month (${Math.max(0, Jc - ceil(r.jobs))} more than projected), which fits capacity at ${(div(Jc, cap.capacity) * 100).toFixed(0)}% utilization. ` +
        (out.req.ticketAtCurrent ? `Or keep ${Math.round(r.jobs)} jobs and raise the average ticket to ${fmt(out.req.ticketAtCurrent)}.` : '');
    }
    return out;
  }

  function reverseAd(s, r) {
    const rv = s.marketing.reverse, ch = r.mkt.paid[rv.channel] || r.mkt.paid[0], value = pos(rv.value);
    if (ch.close <= 0 || ch.cpl <= 0) return { error: 'Set a cost per lead and closing rate above zero for this channel.' };
    const cac = ch.cpl / ch.close;
    let N;
    if (rv.type === 'customers') N = ceil(value);
    else if (rv.type === 'revenue') { if (ch.ticket <= 0) return { error: 'Channel ticket is $0.' }; N = ceil(value / ch.ticket); }
    else {
      const per = ch.contribPerCust - cac;
      if (per <= 0) return { error: `Each customer from this channel costs ${fmt(cac)} to acquire but contributes only ${fmt(ch.contribPerCust)}, so more spend loses money. Lower the CPL or raise the closing rate or ticket.` };
      N = ceil(value / per);
    }
    const leads = ceil(N / ch.close), budget = leads * ch.cpl;
    return { channel: ch.name, customers: N, leads, close: ch.close, budget, revenue: N * ch.ticket, contribution: N * ch.contribPerCust - budget };
  }

  const WHATIFS = [
    ['Raise prices 5%', s => price(s, 1.05)], ['Raise prices 10%', s => price(s, 1.1)], ['Raise prices 20%', s => price(s, 1.2)],
    ['+5 jobs per month', s => addJobs(s, 5), 'Needs 5 more customers each month.'],
    ['+10 jobs per month', s => addJobs(s, 10), 'Needs 10 more customers each month.'],
    ['Technician commission −5 pts', s => { s.tech.commission = Math.max(0, num(s.tech.commission) - 5); }],
    ['Advertising CPL −20%', s => s.marketing.paid.forEach(p => { p.cpl = num(p.cpl) * 0.8; }), 'Manual mode: lower ad cost only; jobs stay as entered.'],
    ['Closing rate +10 pts', s => s.marketing.paid.forEach(p => { p.close = Math.min(100, num(p.close) + 10); }), 'Only adds jobs in marketing-driven mode.'],
    ['Operating expenses −10%', s => { s.expenses.fixed.forEach(i => { i.amount = num(i.amount) * 0.9; }); s.expenses.variable.forEach(i => { i.amount = num(i.amount) * 0.9; }); }],
    ['Hire another technician', s => { s.tech.count = num(s.tech.count) + 1; }, 'Adds payroll cost, not customers. New demand is needed to use the extra labor.'],
    ['Add another crew', s => { s.ops.crews = num(s.ops.crews) + 1; }, 'Adds capacity only. Revenue rises only if you find customers to fill it.'],
    ['Lose 3 more working days/month', s => { s.ops.weatherDays = num(s.ops.weatherDays) + 3; }]
  ];
  function price(s, k) {
    s.ops.ticket = num(s.ops.ticket) * k;
    s.mix.services.forEach(x => { x.price = num(x.price) * k; });
    s.marketing.paid.forEach(p => { p.ticket = num(p.ticket) * k; });
  }
  function addJobs(s, n) { if (s.mode === 'marketing') s.marketing.other[2].customers = num(s.marketing.other[2].customers) + n; else s.ops.jobs = num(s.ops.jobs) + n; }

  function whatIfs(s) {
    const base = compute(s), bg = goalPlan(s, base);
    return WHATIFS.map(([label, mutate, note], i) => {
      const s2 = clone(s); mutate(s2);
      const r2 = compute(s2), g2 = goalPlan(s2, r2);
      return {
        i, label, note: note || '',
        dRevenue: r2.season.revenue - base.season.revenue, dExpenses: r2.season.expenses - base.season.expenses,
        dProfit: r2.season.profit - base.season.profit, dMargin: r2.season.margin - base.season.margin,
        dAttain: g2.attainment - bg.attainment, dCapacity: r2.cap.capacity - base.cap.capacity
      };
    }).sort((a, b) => b.dProfit - a.dProfit);
  }
  function applyWhatIf(s, i) { const s2 = clone(s); WHATIFS[i][1](s2); return s2; }

  function fmt(v, d = 0) {
    if (!Number.isFinite(v)) return '—';
    const a = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return (v < -0.5 * Math.pow(10, -d) ? '-$' : '$') + a;
  }

  const api = { WPM, MONTHS, GOALS, defaultState, compute, goalPlan, reverseAd, whatIfs, applyWhatIf, fmt, num, div, ceil, clone, uid };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Calc = api;
})(this);
