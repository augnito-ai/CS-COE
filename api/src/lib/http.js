const ok = body => ({ status: 200, jsonBody: body });
const err = (status, error) => ({ status, jsonBody: { error } });
function wrap(fn) {
  return async (request, context) => {
    try { return await fn(request, context); }
    catch (e) { context.error(e); return err(e.status || 500, e.status ? e.message : "Something went wrong on the server. Try again, and tell the roster admin if it keeps happening."); }
  };
}
module.exports = { ok, err, wrap };
