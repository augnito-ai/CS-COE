// Keka leave sync. Field names follow Keka's public API; run a dry run first (see README) to confirm them for your account.
const { kekaUsers } = require("./auth");
const store = require("./store");

const env = k => (process.env[k] || "").trim();
const enabled = () => !!(env("KEKA_BASE_URL") && env("KEKA_CLIENT_ID") && env("KEKA_CLIENT_SECRET") && env("KEKA_API_KEY"));

async function token() {
  const body = new URLSearchParams({ grant_type: "kekaapi", scope: "kekaapi", client_id: env("KEKA_CLIENT_ID"), client_secret: env("KEKA_CLIENT_SECRET"), api_key: env("KEKA_API_KEY") });
  const r = await fetch(env("KEKA_TOKEN_URL") || "https://login.keka.com/connect/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body });
  if (!r.ok) throw Object.assign(new Error(`Keka sign-in failed (${r.status}). Check the Keka client ID, secret and API key.`), { status: 502 });
  return (await r.json()).access_token;
}
async function leaveRequests(from, to) {
  const t = await token(), out = [];
  const base = env("KEKA_BASE_URL").replace(/\/+$/, "");
  for (let page = 1; page <= 50; page++) {
    const url = `${base}/api/v1/time/leaverequests?from=${from}&to=${to}&pageNumber=${page}&pageSize=200`;
    const r = await fetch(url, { headers: { Authorization: `Bearer ${t}`, Accept: "application/json" } });
    if (r.status === 429) { await new Promise(res => setTimeout(res, 2000)); page--; continue; }
    if (!r.ok) throw Object.assign(new Error(`Keka returned ${r.status} for leave requests.`), { status: 502 });
    const j = await r.json();
    const rows = j.data || j.items || [];
    out.push(...rows);
    if (!rows.length || (j.totalPages && page >= j.totalPages) || rows.length < 200) break;
  }
  return out;
}
// Keka status can be a number or text; adjust KEKA_STATUS_* app settings if your account differs.
function status(v) {
  const s = String(v ?? "").toLowerCase();
  const approved = (env("KEKA_STATUS_APPROVED") || "1,approved").split(",");
  const pending = (env("KEKA_STATUS_PENDING") || "0,pending,requested").split(",");
  if (approved.includes(s)) return "approved";
  if (pending.includes(s)) return "pending";
  return null; // rejected, cancelled and anything else are dropped
}
const day = v => String(v || "").slice(0, 10);

async function sync({ dryRun = false } = {}) {
  if (!enabled()) throw Object.assign(new Error("Keka isn’t configured yet. Add the KEKA_* app settings first."), { status: 400 });
  const today = new Date(), from = new Date(today), to = new Date(today);
  from.setDate(from.getDate() - 30); to.setDate(to.getDate() + Number(env("KEKA_DAYS_AHEAD") || 90));
  const rows = await leaveRequests(from.toISOString().slice(0, 10), to.toISOString().slice(0, 10));
  if (dryRun) return { dryRun: true, fetched: rows.length, sample: rows.slice(0, 3) };

  const byEmp = new Map(kekaUsers().map(u => [String(u.kekaEmployeeId).toLowerCase(), u]));
  const existing = await store.list("leaves");
  const seen = new Set();
  let upserted = 0, removed = 0;
  for (const r of rows) {
    const empKey = String(r.employeeIdentifier ?? r.employeeId ?? r.employee?.id ?? "").toLowerCase();
    const u = byEmp.get(empKey); if (!u) continue;
    const st = status(r.status ?? r.leaveStatus);
    const docId = "keka-" + String(r.id ?? r.leaveRequestId).replace(/[^A-Za-z0-9_-]/g, "");
    if (!st) { if (existing[docId]) { await store.del("leaves", docId); removed++; } continue; }
    const doc = { csm: u.csmId, start: day(r.fromDate ?? r.startDate), end: day(r.toDate ?? r.endDate), type: r.leaveTypeName || r.leaveType?.name || "Leave", status: st, source: "keka", notes: "From Keka", updatedBy: "keka-sync", updatedAt: new Date().toISOString() };
    if (!doc.start || !doc.end) continue;
    seen.add(docId);
    await store.put("leaves", docId, doc); upserted++;
  }
  // Leave deleted in Keka disappears here too
  for (const [docId, l] of Object.entries(existing)) if (l.source === "keka" && !seen.has(docId) && l.end >= from.toISOString().slice(0, 10)) { await store.del("leaves", docId); removed++; }
  await store.put("config", "keka", { lastSync: new Date().toISOString(), upserted, removed, fetched: rows.length });
  return { upserted, removed, fetched: rows.length };
}
module.exports = { enabled, sync };
