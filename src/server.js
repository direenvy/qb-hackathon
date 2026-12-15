// Café Cover demo server: no dependencies, JSON file storage, simulated purchases only.
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const { assess, price } = require("./rules");
const DEMO_CASES = require("../fixtures/rulebook_cases.json");

const PUBLIC_DIR = path.join(__dirname, "..", "public");

function createStore(file) {
  let data = { applications: {} };
  if (fs.existsSync(file)) data = JSON.parse(fs.readFileSync(file, "utf8"));
  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmp = file + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
    fs.renameSync(tmp, file); // atomic replace so a crash never leaves half a file
  };
  return {
    get: (id) => data.applications[id],
    all: () => Object.values(data.applications),
    put: (app) => { data.applications[app.id] = app; save(); return app; },
  };
}

const now = () => new Date().toISOString();

// Read answers without inventing any: a missing or blank answer stays missing so validation rejects it.
// Accepts camelCase or snake_case keys.
const pickField = (body, camel, snake) => (body[camel] !== undefined ? body[camel] : body[snake]);
function toNumber(v) {
  if (typeof v === "number") return v;
  if (typeof v === "string" && v.trim() !== "") return Number(v);
  return undefined; // null, "", missing, objects: unanswered
}
function toYesNo(v) {
  if (v === true || v === "yes" || v === "Yes") return true;
  if (v === false || v === "no" || v === "No") return false;
  return undefined; // never default to No
}
function normalise(body) {
  const building = pickField(body, "buildingType", "building_type");
  return {
    buildingType: typeof building === "string" ? building.toLowerCase() : undefined,
    staffCount: toNumber(pickField(body, "staffCount", "staff_count")),
    hasFryer: toYesNo(pickField(body, "hasFryer", "has_fryer")),
    annualRevenue: toNumber(pickField(body, "annualRevenue", "annual_revenue")),
  };
}

function createApp({ dataFile }) {
  const store = createStore(dataFile);

  const routes = [
    ["POST", /^\/api\/applications$/, (req, body) => {
      const answers = normalise(body);
      const result = assess(answers);
      if (!result.ok) return [400, { errors: result.errors }];
      const app = {
        id: crypto.randomUUID().slice(0, 8).toUpperCase(),
        createdAt: now(),
        answers,
        status: result.outcome, // quoted | referred
        currency: "MYR",
        premium: result.premium ?? null,
        // Frozen at quote time so later rulebook changes never alter this record.
        ruleVersion: result.ruleVersion,
        breakdown: result.breakdown ?? null,
        rules: result.rules ?? [],
        decision: null,
        purchase: null,
        history: [{ at: now(), event: result.outcome === "quoted" ? `Instant quote RM${result.premium} (rules ${result.ruleVersion})` : `Referred to underwriter (rules ${result.ruleVersion})` }],
      };
      return [201, store.put(app)];
    }],

    ["GET", /^\/api\/applications\/([\w-]+)$/, (req, body, [id]) => {
      const app = store.get(id.toUpperCase());
      return app ? [200, app] : [404, { error: "Application not found" }];
    }],

    ["POST", /^\/api\/applications\/([\w-]+)\/purchase$/, (req, body, [id]) => {
      const app = store.get(id.toUpperCase());
      if (!app) return [404, { error: "Application not found" }];
      if (app.status === "purchased") return [409, { error: "Already purchased" }];
      if (app.status === "offered") {
        if (body.acceptOffer !== true)
          return [409, { error: "You must explicitly accept the underwriter's price before buying" }];
      } else if (app.status !== "quoted") {
        return [409, { error: `Cannot buy an application that is ${app.status}` }];
      }
      app.purchase = { at: now(), premium: app.premium, reference: "SIM-" + crypto.randomBytes(3).toString("hex").toUpperCase(), simulated: true, acceptedOffer: app.status === "offered" };
      app.status = "purchased";
      app.history.push({ at: now(), event: `Simulated purchase ${app.purchase.reference} at RM${app.premium} (no payment taken)` });
      return [200, store.put(app)];
    }],

    // The same rulebook cases the automated tests use, for the demo picker.
    ["GET", /^\/api\/demo-cases$/, () => [200, DEMO_CASES]],

    ["GET", /^\/api\/referrals$/, () => {
      const list = store.all().filter((a) => a.rules.length).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
      return [200, list.map((a) => ({ ...a, suggestedPremium: price(a.answers) }))];
    }],

    ["POST", /^\/api\/applications\/([\w-]+)\/decision$/, (req, body, [id]) => {
      const app = store.get(id.toUpperCase());
      if (!app) return [404, { error: "Application not found" }];
      if (app.status !== "referred") return [409, { error: `Application is ${app.status}, not awaiting review` }];
      const action = body.action;
      const note = typeof body.note === "string" ? body.note.trim() : "";
      if (!["accept", "decline", "offer"].includes(action)) return [400, { error: "Action must be accept, decline or offer" }];
      if (!note) return [400, { error: "A note is required for every decision" }];
      let premium = null;
      if (action !== "decline") {
        premium = Number(body.premium);
        if (!Number.isFinite(premium) || premium <= 0) return [400, { error: "A positive premium is required to accept or offer" }];
        premium = Math.round(premium);
      }
      app.decision = { action, premium, note, at: now() };
      app.status = action === "decline" ? "declined" : "offered";
      app.premium = premium;
      app.history.push({ at: now(), event: action === "decline" ? "Underwriter declined" : `Underwriter ${action === "accept" ? "accepted" : "offered"} at RM${premium}` });
      return [200, store.put(app)];
    }],
  ];

  return http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    const send = (code, obj) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(obj)); };

    if (url.pathname.startsWith("/api/")) {
      for (const [method, re, handler] of routes) {
        const m = url.pathname.match(re);
        if (m && req.method === method) {
          let body = {};
          if (method === "POST") {
            let raw = "";
            for await (const chunk of req) raw += chunk;
            try { body = raw ? JSON.parse(raw) : {}; } catch { return send(400, { error: "Invalid JSON" }); }
          }
          const [code, obj] = handler(req, body, m.slice(1));
          return send(code, obj);
        }
      }
      return send(404, { error: "Not found" });
    }

    // Static files
    const file = url.pathname === "/" ? "index.html" : url.pathname === "/underwriter" ? "underwriter.html" : url.pathname.slice(1);
    const full = path.join(PUBLIC_DIR, path.normalize(file));
    if (!full.startsWith(PUBLIC_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); return res.end("Not found"); }
    const types = { ".html": "text/html", ".css": "text/css", ".js": "text/javascript" };
    res.writeHead(200, { "content-type": (types[path.extname(full)] ?? "application/octet-stream") + "; charset=utf-8" });
    fs.createReadStream(full).pipe(res);
  });
}

module.exports = { createApp };

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const dataFile = process.env.DATA_FILE || path.join(__dirname, "..", "data", "db.json");
  createApp({ dataFile }).listen(port, () => console.log(`Café Cover running at http://localhost:${port}  (underwriter: /underwriter)`));
}
