// Azure Table Storage: one table for roster data, one for the change log.
const { TableClient } = require("@azure/data-tables");

const COLLS = ["accounts", "activities", "leaves", "config"];
const conn = () => {
  const c = process.env.ROSTER_STORAGE;
  if (!c) throw new Error("ROSTER_STORAGE app setting is missing (Azure Storage connection string).");
  return c;
};
let _data, _audit, _ready;
async function ready() {
  if (_ready) return _ready;
  _ready = (async () => {
    const opts = { allowInsecureConnection: /^.*(TableEndpoint|BlobEndpoint)=http:\/\//.test(conn()) }; // local emulator only
    _data = TableClient.fromConnectionString(conn(), process.env.ROSTER_TABLE || "roster", opts);
    _audit = TableClient.fromConnectionString(conn(), process.env.ROSTER_AUDIT_TABLE || "rosteraudit", opts);
    for (const t of [_data, _audit]) { try { await t.createTable(); } catch (e) { if (e.statusCode !== 409) throw e; } }
  })();
  _ready.catch(() => { _ready = null; }); // retry on the next request after a transient failure
  return _ready;
}
const validId = id => typeof id === "string" && /^[A-Za-z0-9_.:@+~-]{1,200}$/.test(id);

async function list(coll) {
  await ready();
  const out = {};
  for await (const e of _data.listEntities({ queryOptions: { filter: `PartitionKey eq '${coll}'` } })) {
    try { out[e.rowKey] = JSON.parse(e.json); } catch { /* skip corrupt row */ }
  }
  return out;
}
async function get(coll, id) {
  await ready();
  try { const e = await _data.getEntity(coll, id); return JSON.parse(e.json); }
  catch (e) { if (e.statusCode === 404) return null; throw e; }
}
async function put(coll, id, doc) {
  await ready();
  const json = JSON.stringify(doc);
  if (json.length > 30000) throw Object.assign(new Error("Entry is too large."), { status: 413 });
  await _data.upsertEntity({ partitionKey: coll, rowKey: id, json }, "Replace");
}
async function del(coll, id) {
  await ready();
  try { await _data.deleteEntity(coll, id); } catch (e) { if (e.statusCode !== 404) throw e; }
}
async function audit(who, action, coll, id, before, after) {
  try {
    await ready();
    const now = new Date();
    const rk = String(9999999999999 - now.getTime()).padStart(13, "0") + "-" + Math.random().toString(36).slice(2, 8);
    const cut = v => (v == null ? "" : JSON.stringify(v).slice(0, 15000));
    await _audit.createEntity({ partitionKey: now.toISOString().slice(0, 7), rowKey: rk, at: now.toISOString(), who, action, coll, id, before: cut(before), after: cut(after) });
  } catch { /* the change itself already succeeded; never fail it over logging */ }
}
async function recentAudit(limit = 200) {
  await ready();
  const month = new Date().toISOString().slice(0, 7), out = [];
  for await (const e of _audit.listEntities({ queryOptions: { filter: `PartitionKey eq '${month}'` } })) { out.push({ at: e.at, who: e.who, action: e.action, coll: e.coll, id: e.id }); if (out.length >= limit) break; }
  return out;
}
module.exports = { COLLS, list, get, put, del, audit, recentAudit, validId };
