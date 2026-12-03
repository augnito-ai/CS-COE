const { app } = require("@azure/functions");
const crypto = require("crypto");
const { identify } = require("../lib/auth");
const keka = require("../lib/keka");
const store = require("../lib/store");
const { ok, err, wrap } = require("../lib/http");

const keyOk = request => {
  const want = process.env.KEKA_SYNC_KEY || "", got = request.headers.get("x-sync-key") || "";
  return want.length >= 24 && got.length === want.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(got));
};

// Called hourly by the scheduled GitHub workflow (with the sync key), or by an admin or manager from the Leave tab.
app.http("kekaSync", {
  methods: ["POST"], authLevel: "anonymous", route: "keka/sync",
  handler: wrap(async request => {
    let who = "scheduler";
    if (!keyOk(request)) {
      const id = await identify(request); if (id.response) return id.response;
      if (!id.rules.canSyncKeka()) return err(403, "Only managers and admins can run the Keka sync.");
      who = id.me.email;
    }
    const dryRun = new URL(request.url).searchParams.get("dryRun") === "1";
    const result = await keka.sync({ dryRun });
    if (!dryRun) await store.audit(who, "keka-sync", "leaves", "*", null, result);
    return ok(result);
  }),
});
