const express = require("express");
const path = require("node:path");
const { randomBytes, timingSafeEqual } = require("node:crypto");
const { createStore } = require("./store");
function createApp(store) {
  const app = express();
  const token = randomBytes(32).toString("hex");
  app.set("view engine", "ejs");
  app.set("views", path.join(__dirname, "views"));
  app.use(express.json({ limit: "16kb" }));
  app.use(express.static(path.join(__dirname, "public")));
  app.get("/", (req, res) => res.render("index", { token }));
  app.get("/api/state", (req, res) => res.json(store.snapshot()));
  app.use("/api", (req, res, next) => {
    const supplied = req.get("X-Demo-Token") || "";
    if (
      supplied.length !== token.length ||
      !timingSafeEqual(Buffer.from(supplied), Buffer.from(token))
    )
      return res.status(403).json({ error: "Refresh the page and try again." });
    next();
  });
  for (const [route, action] of Object.entries({
    locations: "addLocation",
    employees: "addEmployee",
    assets: "addAsset",
    checkout: "checkout",
    return: "returnAsset",
    service: "repair",
  }))
    app.post("/api/" + route, (req, res) => {
      try {
        if (
          !req.body ||
          typeof req.body !== "object" ||
          Array.isArray(req.body)
        )
          throw new Error("Invalid request.");
        store[action](req.body);
        res.json({ message: "Saved" });
      } catch (e) {
        res
          .status(400)
          .json({
            error: /UNIQUE constraint/.test(e.message)
              ? "That asset tag, serial number, or location already exists."
              : e.message,
          });
      }
    });
  app.use((err, req, res, next) =>
    res.status(400).json({ error: "Invalid request body." }),
  );
  return app;
}
if (require.main === module) {
  const store = createStore(
    process.env.DB_PATH || path.join(__dirname, "equipment.sqlite3"),
  );
  store.seed();
  createApp(store).listen(Number(process.env.PORT || 3000), "127.0.0.1", () =>
    console.log(
      "Equipment tracker: http://127.0.0.1:" + (process.env.PORT || 3000),
    ),
  );
}
module.exports = { createApp };
