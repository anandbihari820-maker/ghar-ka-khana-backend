const test = require("node:test");
const assert = require("node:assert/strict");
const express = require("express");
const { once } = require("node:events");

test("cook information requires a verified account", async (t) => {
  const id = "11111111-1111-4111-8111-111111111111";
  const other = "22222222-2222-4222-8222-222222222222";
  const app = express();
  let listingReads = 0;
  app.use((req, res, next) => {
    req.supabase = {
      storage: { from: () => ({ list: async () => ({ data: [] }) }) },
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
            select(columns) { assert.match(columns, /role/); return this; },
            eq(column, value) {
              assert.equal(column, "id");
              assert.equal(value, id);
              return this;
            },
            maybeSingle: async () => ({ data: req.get("authorization") === "Bearer new" ? null : { id, role: req.get("authorization") === "Bearer cook" ? "cook" : "customer" } }),
          };
        }
        if (table === "connection_requests") {
          const filters = {};
          return {
            select() { return this; },
            eq(column, value) { filters[column] = value; return this; },
            in() { return this; },
            order() {
              assert.equal(filters.cook_id, id);
              assert.equal(filters["profiles.role"], "customer");
              return { data: [] };
            },
            maybeSingle() {
              assert.equal(filters["customer.role"], "customer");
              const isCook = req.get("authorization") === "Bearer cook";
              assert.equal(filters[isCook ? "cook_id" : "customer_id"], id);
              if (filters.id === "matched") {
                return { data: {
                  id: filters.id, customer_id: isCook ? other : id, cook_id: isCook ? id : other,
                  customer: { full_name: "Example customer" },
                } };
              }
              return { data: null };
            },
          };
        }
        assert.equal(table, "cook_profiles");
        listingReads++;
        const filters = {};
        return {
          select() { return this; },
          eq(column, value) { filters[column] = value; return this; },
          in(column, ids) {
            assert.equal(column, "id");
            assert.equal(filters["profiles.role"], "cook");
            return { data: [{ id: ids[0], profiles: { full_name: "Example cook" } }] };
          },
          maybeSingle() {
            assert.equal(filters["profiles.role"], "cook");
            return { data: { id: filters.id } };
          },
          then(resolve) {
            assert.equal(filters["profiles.role"], "cook");
            assert.equal(filters.accepting_customers, true);
            resolve({ data: [] });
          },
        };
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
  for (const path of ["cooks", "cooks/" + other, "cooks/" + other + "/photos", "connections/customer/" + id]) {
    assert.equal((await get(path, "cook")).status, 403, path);
  }
  assert.equal((await get("connections/cook/" + id, "member")).status, 403);
  assert.equal((await get("connections/cook/" + other, "cook")).status, 403);
  assert.equal((await get("connections/cook/" + id, "cook")).status, 200);
  for (const token of ["member", "cook"]) {
    assert.equal((await get("connections/" + other, token)).status, 404);
    assert.equal((await get("connections/" + other + "/messages", token)).status, 404);
  }
  assert.equal((await fetch(`http://127.0.0.1:${server.address().port}/api/connections`, {
    method: "POST", headers: { Authorization: "Bearer cook" },
  })).status, 403);
  assert.equal(listingReads, 0);
  const response = await get("cooks", "member");
  assert.equal(response.status, 200);
  assert.match(response.headers.get("cache-control"), /no-store/);
  assert.equal(listingReads, 1);
  for (const token of ["member", "cook"]) {
    const detail = await get("connections/matched", token);
    assert.equal(detail.status, 200);
    const row = await detail.json();
    assert.equal(row.customer.full_name, "Example customer");
    assert.equal(row.cook_profiles.id, token === "cook" ? id : other);
  }
  assert.equal((await get("cooks/" + id + "/photos", "cook")).status, 200);
  assert.equal((await get("cooks/" + other + "/photos", "member")).status, 200);
});
