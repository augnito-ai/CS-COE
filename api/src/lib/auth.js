// Who is signed in (from Static Web Apps) and what they may do (from config/users.json).
const fs = require("fs");
const path = require("path");
const Rules = require("./rules");
const store = require("./store");

let _users;
function users() {
  if (_users) return _users;
  let raw = process.env.ROSTER_USERS_JSON;
  if (!raw) raw = fs.readFileSync(path.join(__dirname, "..", "..", "config", "users.json"), "utf8");
  const list = (JSON.parse(raw).users || []).map(u => ({ ...u, email: String(u.email || "").trim().toLowerCase() }));
  _users = new Map(list.map(u => [u.email, u]));
  return _users;
}
function principal(request) {
  const h = request.headers.get("x-ms-client-principal");
  if (!h) return null;
  try { return JSON.parse(Buffer.from(h, "base64").toString("utf8")); } catch { return null; }
}
const defaults = require("../../data/defaults.json");
async function csmsNow() {
  const cfg = await store.get("config", "main");
  return (cfg && Array.isArray(cfg.csms) && cfg.csms.length) ? cfg.csms : defaults.csms;
}
// Returns { me, rules } or a response object to send back.
async function identify(request) {
  const p = principal(request);
  if (!p || !p.userDetails) return { response: { status: 401, jsonBody: { error: "Please sign in." } } };
  // Microsoft can identify the same person by email, UPN or preferred username; accept any of them
  const want = /(^|\/)(emailaddress|email|upn|preferred_username|name)$/i;
  const cands = [p.userDetails, ...(Array.isArray(p.claims) ? p.claims.filter(c => want.test(String(c.typ || ""))).map(c => c.val) : [])]
    .map(v => String(v || "").trim().toLowerCase()).filter(v => v.includes("@"));
  let email = cands[0] || String(p.userDetails).trim().toLowerCase(), u = null;
  for (const c of cands) { u = users().get(c); if (u) { email = c; break; } }
  if (!u) return { response: { status: 403, jsonBody: { error: "This account doesn’t have access to the CS roster.", email } } };
  const csms = await csmsNow();
  const me = { email, name: u.name || email, role: u.role || "viewer", csmId: u.csmId || "", regions: u.regions || [] };
  const rules = Rules.make(me, { csmRegion: id => (csms.find(c => c.id === id) || {}).region || null });
  return { me, rules, csms };
}
function allocatorNames() {
  return [...users().values()].filter(u => u.role === "manager").map(u => ({ name: u.short || (u.name || u.email).replace(/\s*\(.*\)$/, "").split(" ")[0], regions: u.regions || [] }));
}
function kekaUsers() { return [...users().values()].filter(u => u.kekaEmployeeId && u.csmId); }
module.exports = { identify, allocatorNames, kekaUsers };
