const { test, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createApp } = require("../src/server");

const dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "cafecover-")), "db.json");
let server, base;

async function start() {
  server = createApp({ dataFile });
  await new Promise((r) => server.listen(0, r));
  base = `http://localhost:${server.address().port}`;
}
const stop = () => new Promise((r) => server.close(r));
async function call(method, url, body) {
  const res = await fetch(base + url, { method, headers: { "content-type": "application/json" }, body: body && JSON.stringify(body) });
  return { status: res.status, body: await res.json() };
}

const eligible = { buildingType: "brick", staffCount: 8, hasFryer: true, annualRevenue: 450000 };

before(start);
after(stop);

test("eligible café gets a reproducible quote and can simulate a purchase", async () => {
  const a = await call("POST", "/api/applications", eligible);
  const b = await call("POST", "/api/applications", eligible);
  assert.equal(a.status, 201);
  assert.equal(a.body.status, "quoted");
  assert.equal(a.body.premium, b.body.premium, "same answers give same price");
  assert.equal(a.body.premium, Math.round((400 + 25 * 8 + 0.002 * 450000) * 1.25));

  const p = await call("POST", `/api/applications/${a.body.id}/purchase`, {});
  assert.equal(p.status, 200);
  assert.equal(p.body.status, "purchased");
  assert.equal(p.body.purchase.simulated, true);
});

test("changing only the building to wood (fryer present) refers it and blocks Buy", async () => {
  const r = await call("POST", "/api/applications", { ...eligible, buildingType: "wood" });
  assert.equal(r.body.status, "referred");
  assert.equal(r.body.premium, null);
  assert.equal(r.body.rules[0].code, "WOOD_FRYER");
  const buy = await call("POST", `/api/applications/${r.body.id}/purchase`, {});
  assert.equal(buy.status, 409);
});

test("underwriter returns a revised price and reason; customer sees it and must accept explicitly", async () => {
  const { body: app } = await call("POST", "/api/applications", { ...eligible, buildingType: "wood" });
  const queue = await call("GET", "/api/referrals");
  const item = queue.body.find((x) => x.id === app.id);
  assert.ok(item, "appears in the referral queue");
  assert.deepEqual(item.answers, app.answers);
  assert.equal(item.rules[0].code, "WOOD_FRYER");

  const noNote = await call("POST", `/api/applications/${app.id}/decision`, { action: "offer", premium: 2500 });
  assert.equal(noNote.status, 400, "note is required");

  const d = await call("POST", `/api/applications/${app.id}/decision`, { action: "offer", premium: 2500, note: "Fryer suppression system required; loaded rate." });
  assert.equal(d.body.status, "offered");

  const seen = await call("GET", `/api/applications/${app.id}`);
  assert.equal(seen.body.premium, 2500);
  assert.equal(seen.body.decision.note, "Fryer suppression system required; loaded rate.");

  const unaccepted = await call("POST", `/api/applications/${app.id}/purchase`, {});
  assert.equal(unaccepted.status, 409, "must accept revised price explicitly");
  const bought = await call("POST", `/api/applications/${app.id}/purchase`, { acceptOffer: true });
  assert.equal(bought.body.status, "purchased");
  assert.equal(bought.body.purchase.premium, 2500);
});

test("decline needs a note and leaves nothing to buy", async () => {
  const { body: app } = await call("POST", "/api/applications", { ...eligible, staffCount: 80 });
  assert.equal(app.rules[0].code, "STAFF_LIMIT");
  const d = await call("POST", `/api/applications/${app.id}/decision`, { action: "decline", note: "Too large for this product." });
  assert.equal(d.body.status, "declined");
  assert.equal((await call("POST", `/api/applications/${app.id}/purchase`, { acceptOffer: true })).status, 409);
});

test("invalid answers are rejected", async () => {
  const r = await call("POST", "/api/applications", { buildingType: "straw", staffCount: 0, hasFryer: "maybe", annualRevenue: -1 });
  assert.equal(r.status, 400);
  assert.equal(r.body.errors.length, 4);
});

test("refreshing (server restart) preserves the record", async () => {
  const { body: app } = await call("POST", "/api/applications", eligible);
  await stop();
  await start();
  const again = await call("GET", `/api/applications/${app.id}`);
  assert.equal(again.status, 200);
  assert.deepEqual(again.body, app);
});
