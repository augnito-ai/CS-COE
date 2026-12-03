const R = require("../src/lib/rules");
const ctx = { csmRegion: id => ({ "kingsly-samuel": "GCC", "manjari-y": "India", "sonu-kumar": "India", "sagar-vyas": "India" })[id] || null };
const sonu = R.make({ role: "csm", csmId: "sonu-kumar" }, ctx), manj = R.make({ role: "manager", csmId: "manjari-y", regions: ["India"] }, ctx);
const sam = R.make({ role: "manager", csmId: "kingsly-samuel", regions: ["GCC", "KSA"] }, ctx), iyaz = R.make({ role: "manager", regions: ["*"] }, ctx), admin = R.make({ role: "admin" }, ctx);
const un = { csm: "", country: "UAE" }, toSagar = { csm: "sagar-vyas", country: "UAE" };
const cases = [
  ["CSM cannot allocate unassigned work", !sonu.canSaveActivity(un, { ...un, csm: "sonu-kumar" })],
  ["CSM cannot edit someone else's work", !sonu.canSaveActivity(toSagar, { ...toSagar, notes: "x" })],
  ["CSM can edit own work", sonu.canSaveActivity({ csm: "sonu-kumar", country: "India" }, { csm: "sonu-kumar", country: "India", notes: "x" })],
  ["Sam allocates UAE work", sam.canSaveActivity(un, toSagar)],
  ["Manjari cannot allocate UAE work", !manj.canSaveActivity(un, toSagar)],
  ["Iyaz allocates anywhere", iyaz.canSaveActivity(un, toSagar)],
  ["Admin cannot allocate", !admin.canSaveActivity(un, toSagar)],
];
let fail = 0; for (const [n, v] of cases) { console.log(v ? "PASS" : "FAIL", n); if (!v) fail++; }
if (fail) process.exitCode = 1;
// KSA: Vinayak manages, Sam does not
{
  const ctx2 = { csmRegion: id => ({ "kingsly-samuel": "GCC", "alem-sisay": "KSA", "ibrahim-yaser": "KSA", "sonu-kumar": "India" })[id] || null };
  const vin = R.make({ role: "manager", regions: ["KSA"] }, ctx2), sam2 = R.make({ role: "manager", csmId: "kingsly-samuel", regions: ["GCC"] }, ctx2), alem = R.make({ role: "csm", csmId: "alem-sisay" }, ctx2);
  const unKSA = { csm: "", country: "Saudi Arabia" };
  const more = [
    ["Vinayak allocates KSA work to Alem", vin.canSaveActivity(unKSA, { ...unKSA, csm: "alem-sisay" })],
    ["Sam cannot allocate KSA work", !sam2.canSaveActivity(unKSA, { ...unKSA, csm: "alem-sisay" })],
    ["Vinayak cannot allocate UAE work", !vin.canSaveActivity({ csm: "", country: "UAE" }, { csm: "alem-sisay", country: "UAE" })],
    ["Alem cannot allocate KSA work", !alem.canSaveActivity(unKSA, { ...unKSA, csm: "alem-sisay" })],
    ["Vinayak can adjust Sonu's Saudi deployment", vin.canSaveActivity({ csm: "sonu-kumar", country: "Saudi Arabia" }, { csm: "sonu-kumar", country: "Saudi Arabia", notes: "x" })],
  ];
  for (const [n, v] of more) { console.log(v ? "PASS" : "FAIL", n); if (!v) process.exitCode = 1; }
}
