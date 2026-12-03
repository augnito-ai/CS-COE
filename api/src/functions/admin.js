// Admin tools: load a backup file into the shared roster, and read the recent change log.
const { app } = require("@azure/functions");
const { identify } = require("../lib/auth");
const store = require("../lib/store");
const V = require("../lib/validate");
const { ok, err, wrap } = require("../lib/http");

app.http("import", {
  methods: ["POST"], authLevel: "anonymous", route: "import",
  handler: wrap(async request => {
    const id = await identify(request); if (id.response) return id.response;
    if (!id.rules.canImport()) return err(403, "Only admins can load a backup.");
    const data = await request.json().catch(() => null);
    if (!data || data.app !== "augnito-cs-roster") return err(400, "That file isn’t a CS roster backup.");
    const clean = { activities: V.activity, leaves: V.leave, accounts: V.account, config: V.config };
    let count = 0;
    for (const coll of Object.keys(clean)) {
      for (const [docId, doc] of Object.entries(data[coll] || {})) {
        if (!store.validId(docId) || docId === "keka") continue;
        let d; try { d = clean[coll](doc); } catch { continue; }
        if (coll === "activities") { d.csm = doc.csm || ""; }
        await store.put(coll, docId, { ...d, updatedBy: id.me.email, updatedAt: new Date().toISOString() });
        count++;
      }
    }
    await store.audit(id.me.email, "import", "*", "*", null, { count });
    return ok({ count });
  }),
});

app.http("audit", {
  methods: ["GET"], authLevel: "anonymous", route: "audit",
  handler: wrap(async request => {
    const id = await identify(request); if (id.response) return id.response;
    if (!(id.rules.isAdmin || id.rules.isManager)) return err(403, "Only managers and admins can see the change log.");
    return ok({ entries: await store.recentAudit(300) });
  }),
});
