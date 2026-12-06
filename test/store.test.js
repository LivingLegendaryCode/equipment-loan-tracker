const { test } = require("node:test");
const assert = require("node:assert/strict");
const { createStore } = require("../store");
test("checkout, double checkout, return and repair rules", () => {
  const s = createStore(":memory:");
  try {
    s.seed();
    const state = s.snapshot();
    assert.equal(
      state.assets.find((a) => a.tag === "DEMO-004").status,
      "Overdue",
    );
    const due = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    s.checkout({ asset_id: 1, employee_id: 1, due });
    assert.equal(s.snapshot().assets[0].status, "Assigned");
    assert.throws(
      () => s.checkout({ asset_id: 1, employee_id: 2, due }),
      /already assigned/,
    );
    assert.throws(
      () => s.repair({ asset_id: 1, condition: "Good" }),
      /Return equipment/,
    );
    const loan = s.snapshot().assets[0].loan_id;
    s.returnAsset({ loan_id: loan, condition: "Needs repair" });
    assert.equal(s.snapshot().assets[0].status, "Repair");
    assert.throws(
      () => s.checkout({ asset_id: 1, employee_id: 1, due }),
      /Repair equipment/,
    );
    assert.throws(
      () => s.returnAsset({ loan_id: loan, condition: "Good" }),
      /Active loan/,
    );
    s.repair({ asset_id: 1, condition: "Good" });
    assert.equal(s.snapshot().assets[0].status, "Available");
    assert.equal(
      s.snapshot().history.find((l) => l.id === loan).return_condition,
      "Needs repair",
    );
  } finally {
    s.close();
  }
});
test("validation and unique identifiers", () => {
  const s = createStore(":memory:");
  try {
    s.seed();
    assert.throws(
      () => s.checkout({ asset_id: 1, employee_id: 1, due: "2020-01-01" }),
      /future/,
    );
    assert.throws(
      () => s.checkout({ asset_id: 1, employee_id: 999, due: "2099-01-01" }),
      /Employee/,
    );
    assert.equal(s.snapshot().assets[0].status, "Available");
    assert.throws(
      () =>
        s.addAsset({
          tag: "DEMO-001",
          serial: "OTHER",
          name: "Device",
          category: "Laptop",
          location_id: 1,
          condition: "Good",
        }),
      /UNIQUE/,
    );
    assert.throws(
      () =>
        s.addAsset({
          tag: "OTHER",
          serial: "OTHER",
          name: "Device",
          category: "Laptop",
          location_id: 999,
          condition: "Good",
        }),
      /Location/,
    );
    assert.throws(
      () => s.addEmployee({ name: "", department: "IT" }),
      /Employee/,
    );
    assert.throws(
      () => s.checkout({ asset_id: 1, employee_id: 1, due: "2099-02-31" }),
      /date/,
    );
  } finally {
    s.close();
  }
});
