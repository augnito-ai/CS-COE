const { app } = require("@azure/functions");
const { identify, allocatorNames } = require("../lib/auth");
const store = require("../lib/store");
const { ok, wrap } = require("../lib/http");
const keka = require("../lib/keka");

app.http("me", {
  methods: ["GET"], authLevel: "anonymous", route: "me",
  handler: wrap(async request => {
    const id = await identify(request); if (id.response) return id.response;
    const status = keka.enabled() ? await store.get("config", "keka") : null;
    return ok({ ...id.me, allocators: allocatorNames(), kekaEnabled: keka.enabled(), kekaLastSync: status?.lastSync ? new Date(status.lastSync).toLocaleString("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }) + " IST" : "" });
  }),
});
