// Keep only known fields with sensible types, so nothing unexpected is stored.
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const str = (v, max = 300) => (v == null ? "" : String(v).slice(0, max));
const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
function bad(msg) { return Object.assign(new Error(msg), { status: 400 }); }

function activity(d) {
  const a = {
    accountId: str(d.accountId, 200), title: str(d.title, 200), type: str(d.type, 40), csm: str(d.csm, 80),
    start: str(d.start, 10), end: str(d.end, 10), mode: d.mode === "Remote" ? "Remote" : "Onsite",
    effort: [1, 0.5, 0.25].includes(num(d.effort, 1)) ? num(d.effort, 1) : 1,
    country: str(d.country, 60), location: str(d.location, 120), notes: str(d.notes, 1000), source: str(d.source, 80) || "app",
    status: d.status === "done" ? "done" : "", completedAt: d.status === "done" ? str(d.completedAt, 40) : "",
  };
  if (!DATE.test(a.start) || !DATE.test(a.end) || a.end < a.start) throw bad("Check the start and end dates.");
  if (!a.accountId && !a.title) throw bad("Pick a client or describe the work.");
  return a;
}
function leave(d) {
  const l = { csm: str(d.csm, 80), start: str(d.start, 10), end: str(d.end, 10), type: str(d.type, 40) || "Leave", status: d.status === "pending" ? "pending" : "approved", source: "manual", notes: str(d.notes, 500) };
  if (!l.csm || !DATE.test(l.start) || !DATE.test(l.end) || l.end < l.start) throw bad("Check the CSM and the leave dates.");
  return l;
}
function account(d) {
  const a = { stage: ["poc", "onboarding", "adoption", "expansion"].includes(d.stage) ? d.stage : "adoption", confirmed: !!d.confirmed, note: str(d.note, 500) };
  if (d.added) Object.assign(a, { added: true, name: str(d.name, 200), country: str(d.country, 60), tier: str(d.tier, 20), product: str(d.product, 20), users: num(d.users), csm: str(d.csm, 80) });
  if (d.added && !a.name) throw bad("The client needs a name.");
  return a;
}
function config(d) {
  const out = {};
  if (Array.isArray(d.csms)) out.csms = d.csms.slice(0, 100).map(c => ({ id: str(c.id, 80), name: str(c.name, 120), region: str(c.region, 20), country: str(c.country, 60), base: str(c.base, 80), weekOff: (c.weekOff || []).map(Number).filter(n => n >= 0 && n <= 6), active: c.active !== false, lead: !!c.lead }));
  if (d.buffer && typeof d.buffer === "object") { out.buffer = {}; for (const k of Object.keys(d.buffer)) out.buffer[str(k, 20)] = Math.min(80, Math.max(0, num(d.buffer[k], 20))); }
  if (Array.isArray(d.holidays)) out.holidays = d.holidays.slice(0, 300).filter(h => DATE.test(h.date)).map(h => ({ date: h.date, country: str(h.country, 60), name: str(h.name, 120) }));
  if (d.playbook) out.playbook = d.playbook;
  return out;
}
module.exports = { activity, leave, account, config };
