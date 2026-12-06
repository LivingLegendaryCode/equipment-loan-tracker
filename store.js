const { DatabaseSync } = require("node:sqlite");
function createStore(filename = "equipment.sqlite3") {
  const db = new DatabaseSync(filename);
  db.exec(`PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS locations(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE);
 CREATE TABLE IF NOT EXISTS employees(id INTEGER PRIMARY KEY,name TEXT NOT NULL,department TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY,tag TEXT NOT NULL UNIQUE,serial TEXT NOT NULL UNIQUE,name TEXT NOT NULL,category TEXT NOT NULL,location_id INTEGER NOT NULL REFERENCES locations(id),condition TEXT NOT NULL CHECK(condition IN ('Good','Fair','Needs repair')),repair INTEGER NOT NULL DEFAULT 0 CHECK(repair IN (0,1)));
 CREATE TABLE IF NOT EXISTS loans(id INTEGER PRIMARY KEY,asset_id INTEGER NOT NULL REFERENCES assets(id),employee_id INTEGER NOT NULL REFERENCES employees(id),checked_out TEXT NOT NULL,due TEXT NOT NULL,returned TEXT,return_condition TEXT);
 CREATE UNIQUE INDEX IF NOT EXISTS one_active_loan ON loans(asset_id) WHERE returned IS NULL;`);
  const all = (sql, ...args) => db.prepare(sql).all(...args);
  const get = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const text = (v, label, max = 100) => {
    if (typeof v !== "string" || !v.trim() || v.trim().length > max)
      throw new Error(`${label} must contain 1–${max} characters.`);
    return v.trim();
  };
  const id = (v) => {
    if (!Number.isSafeInteger(v) || v < 1)
      throw new Error("Choose a valid record.");
    return v;
  };
  const conditions = ["Good", "Fair", "Needs repair"];
  function snapshot() {
    const today = new Date().toISOString().slice(0, 10);
    const assets = all(
      `SELECT a.*,l.name location,e.name borrower,x.id loan_id,x.due FROM assets a JOIN locations l ON l.id=a.location_id LEFT JOIN loans x ON x.asset_id=a.id AND x.returned IS NULL LEFT JOIN employees e ON e.id=x.employee_id ORDER BY a.tag`,
    ).map((a) => ({
      ...a,
      status: a.loan_id
        ? a.due < today
          ? "Overdue"
          : "Assigned"
        : a.repair
          ? "Repair"
          : "Available",
    }));
    return {
      assets,
      employees: all("SELECT * FROM employees ORDER BY name"),
      locations: all("SELECT * FROM locations ORDER BY name"),
      history: all(
        `SELECT x.*,a.tag,a.name asset,e.name employee FROM loans x JOIN assets a ON a.id=x.asset_id JOIN employees e ON e.id=x.employee_id ORDER BY x.id DESC`,
      ),
    };
  }
  function addLocation(data) {
    run("INSERT INTO locations(name) VALUES (?)", text(data.name, "Location"));
  }
  function addEmployee(data) {
    run(
      "INSERT INTO employees(name,department) VALUES (?,?)",
      text(data.name, "Employee"),
      text(data.department, "Department"),
    );
  }
  function addAsset(data) {
    if (!conditions.includes(data.condition))
      throw new Error("Choose a valid condition.");
    if (!get("SELECT id FROM locations WHERE id=?", id(data.location_id)))
      throw new Error("Location does not exist.");
    run(
      "INSERT INTO assets(tag,serial,name,category,location_id,condition,repair) VALUES (?,?,?,?,?,?,?)",
      text(data.tag, "Asset tag", 40),
      text(data.serial, "Serial number", 80),
      text(data.name, "Device name"),
      text(data.category, "Category", 40),
      data.location_id,
      data.condition,
      data.condition === "Needs repair" ? 1 : 0,
    );
  }
  function checkout(data) {
    id(data.asset_id);
    id(data.employee_id);
    const today = new Date().toISOString().slice(0, 10);
    if (
      typeof data.due !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(data.due) ||
      !Number.isFinite(Date.parse(data.due)) ||
      new Date(data.due).toISOString().slice(0, 10) !== data.due ||
      data.due < today
    )
      throw new Error("Choose today or a future return date.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const asset = get("SELECT * FROM assets WHERE id=?", data.asset_id);
      if (!asset) throw new Error("Asset does not exist.");
      if (asset.repair)
        throw new Error("Repair equipment cannot be checked out.");
      if (
        get(
          "SELECT id FROM loans WHERE asset_id=? AND returned IS NULL",
          data.asset_id,
        )
      )
        throw new Error("This asset is already assigned.");
      if (!get("SELECT id FROM employees WHERE id=?", data.employee_id))
        throw new Error("Employee does not exist.");
      run(
        "INSERT INTO loans(asset_id,employee_id,checked_out,due) VALUES (?,?,?,?)",
        data.asset_id,
        data.employee_id,
        new Date().toISOString(),
        data.due,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function returnAsset(data) {
    id(data.loan_id);
    if (!conditions.includes(data.condition))
      throw new Error("Choose a valid return condition.");
    db.exec("BEGIN IMMEDIATE");
    try {
      const loan = get(
        "SELECT * FROM loans WHERE id=? AND returned IS NULL",
        data.loan_id,
      );
      if (!loan) throw new Error("Active loan not found.");
      run(
        "UPDATE loans SET returned=?,return_condition=? WHERE id=?",
        new Date().toISOString(),
        data.condition,
        data.loan_id,
      );
      run(
        "UPDATE assets SET condition=?,repair=? WHERE id=?",
        data.condition,
        data.condition === "Needs repair" ? 1 : 0,
        loan.asset_id,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  function repair(data) {
    id(data.asset_id);
    if (!conditions.includes(data.condition))
      throw new Error("Choose a valid condition.");
    if (!get("SELECT id FROM assets WHERE id=?", data.asset_id))
      throw new Error("Asset does not exist.");
    if (
      get(
        "SELECT id FROM loans WHERE asset_id=? AND returned IS NULL",
        data.asset_id,
      )
    )
      throw new Error("Return equipment before changing its service status.");
    run(
      "UPDATE assets SET condition=?,repair=? WHERE id=?",
      data.condition,
      data.condition === "Needs repair" ? 1 : 0,
      data.asset_id,
    );
  }
  function seed() {
    if (get("SELECT count(*) n FROM locations").n) return;
    db.exec("BEGIN");
    try {
      addLocation({ name: "Houston Demo Office" });
      addLocation({ name: "Demo Equipment Storage" });
      addEmployee({ name: "Alex Sample", department: "Operations" });
      addEmployee({ name: "Jordan Example", department: "IT Support" });
      for (const [tag, serial, name, category, location_id, condition] of [
        ["DEMO-001", "SAMPLE-LAP-001", "ThinkPad loaner", "Laptop", 2, "Good"],
        [
          "DEMO-002",
          "SAMPLE-PHN-002",
          "iPhone test device",
          "Phone",
          1,
          "Fair",
        ],
        [
          "DEMO-003",
          "SAMPLE-MON-003",
          "24-inch display",
          "Monitor",
          2,
          "Needs repair",
        ],
        [
          "DEMO-004",
          "SAMPLE-LAP-004",
          "Field support laptop",
          "Laptop",
          1,
          "Good",
        ],
      ])
        addAsset({ tag, serial, name, category, location_id, condition });
      const past = new Date(Date.now() - 86400000 * 2)
        .toISOString()
        .slice(0, 10);
      run(
        "INSERT INTO loans(asset_id,employee_id,checked_out,due) VALUES (?,?,?,?)",
        4,
        1,
        new Date(Date.now() - 86400000 * 7).toISOString(),
        past,
      );
      db.exec("COMMIT");
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  return {
    snapshot,
    addLocation,
    addEmployee,
    addAsset,
    checkout,
    returnAsset,
    repair,
    seed,
    close: () => db.close(),
  };
}
module.exports = { createStore };
