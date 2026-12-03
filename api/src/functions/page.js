// Serves pages that contain client data (Report Studio) only to people on the access list.
const { app } = require("@azure/functions");
const fs = require("fs");
const path = require("path");
const { identify } = require("../lib/auth");
const { err, wrap } = require("../lib/http");

const PAGES = { reports: "reports.html" };
const cache = {};

app.http("page", {
  methods: ["GET"], authLevel: "anonymous", route: "page/{name}",
  handler: wrap(async request => {
    const id = await identify(request); if (id.response) return id.response;
    const file = PAGES[request.params.name];
    if (!file) return err(404, "Unknown page.");
    cache[file] ||= fs.readFileSync(path.join(__dirname, "..", "..", "pages", file), "utf8");
    return { status: 200, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }, body: cache[file] };
  }),
});
