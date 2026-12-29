/* For the tests written before Broadcast on Messenger opened on its list (round 12): they give what `broadcasts/latest/` used to answer, and this gives the same
   store as the list contract answers it at `broadcasts/`: the one broadcast as a row, and as `active` while it is waiting or sending. Any other answer (a 404, a
   429, "offline") goes through as it is. */
export function listRoutes(routes, key = "GET inquiries/messenger/broadcasts/latest/") {
  if (!routes[key]) return routes;
  const out = { ...routes };
  delete out[key];
  out[key.replace("latest/", "")] = routes[key].map((a) => {
    if (!a || !a.body || a.body.broadcast === undefined) return a;
    const b = a.body.broadcast, row = b && { ...b };
    if (row) delete row.problems;
    return { ...a, body: { items: b ? [row] : [], next_cursor: null, active: b && (b.state === "waiting" || b.state === "sending") ? b : null, messenger_image_available: a.body.messenger_image_available === true } };
  });
  return out;
}
