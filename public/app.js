let state, route;
const token = document.querySelector("meta[name=demo-token]").content;
const $ = (s) => document.querySelector(s);
const node = (tag, text) => {
  const n = document.createElement(tag);
  if (text !== undefined) n.textContent = text;
  return n;
};
async function api(path, data) {
  const response = await fetch(
    "/api/" + path,
    data === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Demo-Token": token,
          },
          body: JSON.stringify(data),
        },
  );
  const body = await response.json();
  if (!response.ok) throw Error(body.error || "Request failed");
  return body;
}
async function refresh() {
  state = await api("state");
  render();
}
function render() {
  const stats = $("#stats");
  stats.replaceChildren();
  for (const s of ["Available", "Assigned", "Overdue", "Repair"]) {
    const n = node("div");
    n.className = "stat";
    n.append(
      node("strong", state.assets.filter((a) => a.status === s).length),
      node("span", s),
    );
    stats.append(n);
  }
  const rows = $("#inventory");
  rows.replaceChildren();
  const query = $("#search").value.toLowerCase(),
    filter = $("#filter").value;
  for (const a of state.assets.filter(
    (a) =>
      (!filter || a.status === filter) &&
      [a.tag, a.serial, a.name, a.borrower || ""]
        .join(" ")
        .toLowerCase()
        .includes(query),
  )) {
    const tr = node("tr");
    const asset = node("td", a.tag);
    asset.append(node("small", a.serial));
    const device = node("td", a.name);
    device.append(node("small", a.category + " · " + a.condition));
    const status = node("td");
    const pill = node("span", a.status);
    pill.className = "status " + a.status;
    status.append(pill);
    const person = node("td", a.borrower || "—");
    if (a.due) person.append(node("small", "Due " + a.due));
    const actions = node("td");
    if (a.loan_id) {
      const b = node("button", "Return");
      b.onclick = () => open("return", a);
      actions.append(b);
    } else {
      if (a.status === "Available") {
        const b = node("button", "Check out");
        b.onclick = () => open("checkout", a);
        actions.append(b);
      }
      const b = node(
        "button",
        a.status === "Repair" ? "Complete repair" : "Service status",
      );
      b.onclick = () => open("service", a);
      actions.append(b);
    }
    tr.append(asset, device, node("td", a.location), status, person, actions);
    rows.append(tr);
  }
  if (!rows.children.length) {
    const tr = node("tr"),
      td = node("td", "No matching equipment.");
    td.colSpan = 6;
    tr.append(td);
    rows.append(tr);
  }
  const history = $("#history");
  history.replaceChildren();
  for (const l of state.history) {
    const n = node("div");
    n.className = "history-item";
    n.append(
      node("strong", l.tag + " · " + l.asset),
      node("small", l.employee + " · Due " + l.due),
      node(
        "small",
        l.returned
          ? "Returned " + l.returned.slice(0, 10) + " · " + l.return_condition
          : "Checked out " + l.checked_out.slice(0, 10) + " · Active",
      ),
    );
    history.append(n);
  }
  if (!state.history.length) history.textContent = "No loans yet.";
  $("#directory").textContent =
    state.employees.length +
    " employees · " +
    state.locations.map((l) => l.name).join(" / ");
}
function field(name, label, type = "text", options) {
  const l = node("label", label);
  let input;
  if (options) {
    input = node("select");
    for (const [value, text] of options) {
      const o = node("option", text);
      o.value = value;
      input.append(o);
    }
  } else {
    input = node("input");
    input.type = type;
    input.maxLength = 100;
  }
  input.name = name;
  input.required = true;
  l.append(input);
  $("#fields").append(l);
  return input;
}
function open(kind, a) {
  route = kind;
  $("#fields").replaceChildren();
  $("#dialog-error").textContent = "";
  $("#dialog-title").textContent = {
    assets: "Add equipment",
    checkout: "Check out " + a?.tag,
    return: "Return " + a?.tag,
    service: "Service " + a?.tag,
  }[kind];
  const hidden = (name, value) => {
    const i = node("input");
    i.type = "hidden";
    i.name = name;
    i.value = value;
    $("#fields").append(i);
  };
  if (kind === "assets") {
    field("tag", "Asset tag");
    field("serial", "Serial number");
    field("name", "Device name");
    field(
      "category",
      "Category",
      "text",
      ["Laptop", "Phone", "Monitor", "Accessory"].map((v) => [v, v]),
    );
    field(
      "location_id",
      "Location",
      "text",
      state.locations.map((l) => [l.id, l.name]),
    );
  }
  if (kind === "checkout") {
    hidden("asset_id", a.id);
    field(
      "employee_id",
      "Employee",
      "text",
      state.employees.map((e) => [e.id, e.name + " · " + e.department]),
    );
    const due = field("due", "Return due", "date");
    due.min = new Date().toISOString().slice(0, 10);
  } else {
    if (kind === "return") hidden("loan_id", a.loan_id);
    if (kind === "service") hidden("asset_id", a.id);
    field(
      "condition",
      kind === "return" ? "Return condition" : "Condition",
      "text",
      ["Good", "Fair", "Needs repair"].map((v) => [v, v]),
    );
  }
  $("#dialog").showModal();
}
$("#action").onsubmit = async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(event.target));
  for (const key of ["location_id", "asset_id", "employee_id", "loan_id"])
    if (data[key]) data[key] = Number(data[key]);
  try {
    await api(route, data);
    $("#dialog").close();
    await refresh();
    $("#message").textContent = "Saved successfully.";
  } catch (e) {
    $("#dialog-error").textContent = e.message;
  }
};
for (const [selector, path] of [
  ["#employee", "employees"],
  ["#location", "locations"],
])
  $(selector).onsubmit = async (event) => {
    event.preventDefault();
    try {
      await api(path, Object.fromEntries(new FormData(event.target)));
      event.target.reset();
      await refresh();
      $("#message").textContent = "Added successfully.";
    } catch (e) {
      $("#message").textContent = e.message;
    }
  };
$("#cancel").onclick = () => $("#dialog").close();
$("#add-toggle").onclick = () => open("assets");
$("#search").oninput = render;
$("#filter").onchange = render;
refresh().catch((e) => ($("#message").textContent = e.message));
