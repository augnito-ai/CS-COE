// Create, change or delete one roster entry. Every rule is checked here, on the server.
const { app } = require("@azure/functions");
const { identify } = require("../lib/auth");
const store = require("../lib/store");
const V = require("../lib/validate");
const { ok, err, wrap } = require("../lib/http");
const masterIndex = Object.fromEntries(require("../../data/accounts.json").map(a => [a[0], { csm: a[5], name: a[1], country: a[2] }]));

const DENY = "You don’t have permission to make this change.";

async function handle(request) {
  const id0 = await identify(request); if (id0.response) return id0.response;
  const { me, rules } = id0;
  const coll = request.params.coll, id = request.params.id;
  if (!["accounts", "activities", "leaves", "config"].includes(coll) || !store.validId(id)) return err(400, "Unknown entry.");
  const before = await store.get(coll, id);
  const isDelete = request.method === "DELETE";
  let after = null;
  if (!isDelete) { const body = await request.json().catch(() => null); if (!body || typeof body !== "object") return err(400, "Nothing to save."); after = body; }

  if (coll === "activities") {
    if (isDelete) { if (!before) return ok({ deleted: true }); if (!rules.canDeleteActivity(before)) return err(403, DENY); }
    else {
      after = V.activity(after);
      if (!rules.canSaveActivity(before, after)) {
        const allocating = before && (before.csm || "") !== after.csm;
        return err(403, allocating ? "Only a manager for this region can allocate work to someone else." : "You can only book or change your own work.");
      }
    }
  } else if (coll === "leaves") {
    if (before && before.source === "keka") return err(403, "Leave from Keka can only be changed in Keka.");
    if (isDelete) { if (!before) return ok({ deleted: true }); if (!rules.canEditLeave(before)) return err(403, DENY); }
    else { after = V.leave(after); if (!rules.canEditLeave(after) || (before && !rules.canEditLeave(before))) return err(403, "You can only add or change your own leave."); }
  } else if (coll === "accounts") {
    const base = masterIndex[id] || {};
    const eff = x => ({ ...base, ...(x || {}) });
    if (isDelete) { if (!before) return ok({ deleted: true }); if (!(before.added && rules.canEditAccount(eff(before)))) return err(403, DENY); }
    else {
      after = V.account(after);
      if (!before && !masterIndex[id] && !after.added) return err(400, "Unknown client.");
      if (!rules.canEditAccount(eff(after)) || (before && !rules.canEditAccount(eff(before)))) return err(403, "You can only change your own clients.");
      if (before && before.added && after.csm !== before.csm && !(rules.isAdmin || rules.isManager)) return err(403, "Only a manager can change who owns a client.");
    }
  } else if (coll === "config") {
    if (id !== "main" || !rules.canEditConfig()) return err(403, "Only admins can change settings.");
    if (isDelete) return err(400, "Settings can’t be deleted.");
    after = V.config(after);
  }

  const stamp = { updatedBy: me.email, updatedAt: new Date().toISOString() };
  if (isDelete) { await store.del(coll, id); await store.audit(me.email, "delete", coll, id, before, null); return ok({ deleted: true }); }
  const doc = { ...after, ...stamp };
  await store.put(coll, id, doc);
  await store.audit(me.email, before ? "update" : "create", coll, id, before, doc);
  return ok({ data: doc });
}

app.http("items", { methods: ["PUT", "DELETE"], authLevel: "anonymous", route: "items/{coll}/{id}", handler: wrap(handle) });
