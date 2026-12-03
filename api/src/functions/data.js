const { app } = require("@azure/functions");
const { identify } = require("../lib/auth");
const store = require("../lib/store");
const { ok, wrap } = require("../lib/http");
const master = require("../../data/accounts.json");

app.http("data", {
  methods: ["GET"], authLevel: "anonymous", route: "data",
  handler: wrap(async request => {
    const id = await identify(request); if (id.response) return id.response;
    const [accounts, activities, leaves, config] = await Promise.all(["accounts", "activities", "leaves", "config"].map(store.list));
    delete config.keka; // internal sync status
    return ok({ master, accounts, activities, leaves, config });
  }),
});
