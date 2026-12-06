const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createStore } = require("../store");
const { createApp } = require("../server");
test("HTTP page, token protection and equipment flow", async () => {
  const store = createStore(":memory:");
  store.seed();
  const server = createApp(store).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const base = "http://127.0.0.1:" + server.address().port;
  try {
    const html = await (await fetch(base)).text();
    assert.match(html, /Equipment Loan Tracker/);
    const token = html.match(/name="demo-token" content="([^"]+)"/)[1];
    const post = (path, data, t = token) =>
      fetch(base + "/api/" + path, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Demo-Token": t },
        body: JSON.stringify(data),
      });
    assert.equal((await post("checkout", {}, "bad")).status, 403);
    assert.equal(
      (
        await post("checkout", {
          asset_id: 1,
          employee_id: 1,
          due: "2099-01-01",
        })
      ).status,
      200,
    );
    assert.equal(
      (
        await post("checkout", {
          asset_id: 1,
          employee_id: 1,
          due: "2099-01-01",
        })
      ).status,
      400,
    );
    const state = await (await fetch(base + "/api/state")).json();
    const loan = state.assets.find((a) => a.id === 1).loan_id;
    assert.equal(
      (await post("return", { loan_id: loan, condition: "Good" })).status,
      200,
    );
    assert.equal((await fetch(base + "/app.js")).status, 200);
  } finally {
    await new Promise((r) => server.close(r));
    store.close();
  }
});
