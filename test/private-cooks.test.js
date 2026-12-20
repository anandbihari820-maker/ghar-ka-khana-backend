const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");

test("cook information requires a verified account", async (t) => {
  const id = "11111111-1111-4111-8111-111111111111";
  const app = express();
  let listingReads = 0;
  app.use((req, res, next) => {
    req.supabase = {
      auth: {
        async getUser(token) {
          if (token === "expired") return { error: new Error("Expired") };
          if (token === "offline") throw new Error("Auth unavailable");
          return { data: { user: { id, is_anonymous: token === "guest" } } };
        },
      },
      from(table) {
        if (table === "profiles") {
          return {
            select() { return this; },
            eq(column, value) {
              assert.equal(column, "id");
              assert.equal(value, id);
              return this;
            },
            maybeSingle: async () => ({ data: req.get("authorization") === "Bearer new" ? null : { id } }),
          };
        }
        assert.equal(table, "cook_profiles");
        listingReads++;
        return { select() { return this; }, eq: () => ({ data: [] }) };
      },
    };
    next();
  });
  for (const route of ["cooks", "connections", "arrangements"]) {
    app.use("/api/" + route, require("../routes/" + route));
  }
  const server = app.listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const get = (path, token) => fetch(`http://127.0.0.1:${server.address().port}/api/${path}`, {
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  for (const path of ["cooks", "cooks/" + id, "cooks/" + id + "/photos", "connections/customer/" + id,
    "connections/cook/" + id, "connections/" + id, "connections/" + id + "/messages", "arrangements/" + id]) {
    const response = await get(path);
    assert.equal(response.status, 401, path);
    assert.match(response.headers.get("cache-control"), /no-store/);
  }
  for (const [token, status] of [["expired", 401], ["guest", 401], ["new", 403], ["offline", 503]]) {
    assert.equal((await get("cooks", token)).status, status);
  }
  assert.equal((await get("connections/customer/other", "member")).status, 403);
  assert.equal(listingReads, 0);
  const response = await get("cooks", "member");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(listingReads, 1);
});
