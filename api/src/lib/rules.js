/* Augnito CS roster: who may change what.
   The same file runs in the browser (to show or hide controls) and in the Azure API (to enforce). */
(function (root) {
  const REGION_COUNTRIES = {
    GCC: ["UAE", "Qatar", "Oman", "Bahrain", "Kuwait"],
    KSA: ["Saudi Arabia"],
    India: ["India", "Bangladesh", "Nepal", "Sri Lanka"],
  };
  function regionOfCountry(c) { for (const r in REGION_COUNTRIES) if (REGION_COUNTRIES[r].includes(c)) return r; return null; }

  // ctx: { csmRegion(csmId) -> region|null }
  function make(me, ctx) {
    me = me || { role: "viewer" };
    const role = me.role || "viewer";
    const regions = me.regions || [];
    const covers = r => regions.includes("*") || (r && regions.includes(r));
    const isManager = role === "manager";
    const isAdmin = role === "admin";
    const actRegion = a => regionOfCountry(a.country) || (a.csm ? ctx.csmRegion(a.csm) : null);
    const own = id => !!id && !!me.csmId && id === me.csmId;
    const managesActivity = a => isManager && (covers(actRegion(a)) || (a.csm && covers(ctx.csmRegion(a.csm))));

    const R = {
      role, me, isManager, isAdmin, covers,
      // Allocating = giving work to someone other than yourself, or taking it off someone
      canAllocate: a => managesActivity(a),
      canEditActivity: a => !!a && (managesActivity(a) || (!!a.csm && own(a.csm) && role !== "viewer")),
      canCreateActivity: a => role !== "viewer" && !isAdmin && (managesActivity(a) || own(a.csm) || a.csm === ""),
      canSaveActivity(before, after) {
        if (role === "viewer" || isAdmin) return false;
        if (!before) {
          if (after.csm && !own(after.csm) && !managesActivity(after)) return false;
          return R.canCreateActivity(after);
        }
        if (!R.canEditActivity(before)) return false;
        if ((before.csm || "") !== (after.csm || "")) return managesActivity(before) && managesActivity(after);
        return R.canEditActivity(after);
      },
      canDeleteActivity: a => R.canEditActivity(a),
      canEditLeave: l => !!l && l.source !== "keka" && role !== "viewer" && !isAdmin && (own(l.csm) || (isManager && covers(ctx.csmRegion(l.csm)))),
      canEditAccount: acc => !!acc && role !== "viewer" && (isAdmin || own(acc.csm) || (isManager && covers(ctx.csmRegion(acc.csm)))),
      canEditConfig: () => isAdmin || (isManager && regions.includes("*")),
      canImport: () => isAdmin || (isManager && regions.includes("*")),
      canSyncKeka: () => isAdmin || isManager,
    };
    return R;
  }
  const api = { make, REGION_COUNTRIES, regionOfCountry };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RosterRules = api;
})(typeof window !== "undefined" ? window : globalThis);
