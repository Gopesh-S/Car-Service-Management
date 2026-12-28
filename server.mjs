// AutoNexa server: serves the website and stores data in data/autonexa.db. No npm packages needed.
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { root, PUBLIC, PORT, publicUrl, operator, admin, smtp, dataDir } from "./config.mjs";
import { sendMail } from "./mail.mjs";

const dist = path.join(root, "client", "dist");
const URL_ = `http://127.0.0.1:${PORT}`;
fs.mkdirSync(dataDir, { recursive: true });
const db = new DatabaseSync(path.join(dataDir, "autonexa.db"));
db.exec("PRAGMA foreign_keys=ON");
db.exec(fs.readFileSync(path.join(root, "server", "schema.sql"), "utf8"));
// Upgrade databases made by the earlier version without losing data.
const addColumn = (table, column, type) => { if (!db.prepare(`PRAGMA table_info(${table})`).all().some((c) => c.name === column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`); };
addColumn("users", "email_opt_in", "INTEGER NOT NULL DEFAULT 0");
addColumn("users", "consent_at", "TEXT");
addColumn("users", "deleted", "INTEGER NOT NULL DEFAULT 0");
addColumn("vehicles", "next_service_date", "TEXT");
for (const column of ["phone", "address", "hours", "services"]) addColumn("garages", column, "TEXT NOT NULL DEFAULT ''");
addColumn("bookings", "delivered_date", "TEXT");
addColumn("vehicles", "added_on", "TEXT");

const all = (sql, ...a) => db.prepare(sql).all(...a);
const get = (sql, ...a) => db.prepare(sql).get(...a);
const run = (sql, ...a) => db.prepare(sql).run(...a);
const day = (offset = 0) => { const d = new Date(); d.setDate(d.getDate() + offset); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const sha = (v) => crypto.createHash("sha256").update(v).digest("hex");
const hash = (pw, salt = crypto.randomBytes(16).toString("hex")) => `${salt}:${crypto.scryptSync(pw, salt, 32).toString("hex")}`;
const verify = (pw, stored) => crypto.timingSafeEqual(Buffer.from(hash(pw, stored.split(":")[0])), Buffer.from(stored));

class Fail extends Error { constructor(status, msg) { super(msg); this.status = status; } }
const need = (cond, msg, status = 400) => { if (!cond) throw new Fail(status, msg); };
const text = (v, label, max = 120) => { const s = String(v ?? "").trim(); need(s && s.length <= max, `${label} is required (up to ${max} characters).`); return s; };
const amount = (v) => { const n = Number(v); need(Number.isInteger(n) && n > 0 && n <= 10000000, "Enter a whole amount above 0."); return n; };

function createUser({ name, email, phone = "", city = "", password, role }) {
  email = text(email, "Email", 200).toLowerCase();
  need(/^\S+@\S+\.\S+$/.test(email), "Enter a valid email.");
  need(String(password ?? "").length >= 8, "Password needs at least 8 characters.");
  need(!get("SELECT 1 FROM users WHERE email=?", email), "That email is already registered.", 409);
  return Number(run("INSERT INTO users(name,email,phone,city,password_hash,role) VALUES(?,?,?,?,?,?)",
    text(name, "Name"), email, String(phone).trim(), String(city).trim(), hash(String(password)), role).lastInsertRowid);
}
function createClient(p) {
  const id = Number(run("INSERT INTO users(name,email,password_hash,role,email_opt_in,consent_at) VALUES(?,?,?,'client',?,CURRENT_TIMESTAMP)", p.name, p.email, p.passwordHash, p.optIn).lastInsertRowid);
  return get("SELECT * FROM users WHERE id=?", id);
}
function createGarage(b) {
  const garageName = text(b.garageName, "Garage name"), city = text(b.city, "City", 60);
  const userId = createUser({ ...b, role: "garage" });
  const id = Number(run("INSERT INTO garages(user_id,name,city,code) VALUES(?,?,?,?)", userId, garageName, city, `AN-${userId}`).lastInsertRowid);
  return id;
}

function seed() {
  if (PUBLIC) {
    if (get("SELECT 1 FROM users WHERE email LIKE '%@demo.cars'")) { console.error("This database has demo accounts with a public password. Start public mode with an empty data folder."); process.exit(1); }
    if (!get("SELECT 1 FROM users WHERE role='admin'")) {
      if (admin.password.length < 12 || !admin.email) { console.error("First public start needs ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters)."); process.exit(1); }
      createUser({ name: "Administrator", email: admin.email, password: admin.password, role: "admin" });
    }
    return;
  }
  if (get("SELECT 1 FROM users")) return;
  const pw = "password";
  createUser({ name: "Demo Administrator", email: "admin@demo.cars", password: pw, role: "admin" });
  const c1 = createUser({ name: "Ananya Rao", email: "ananya.rao@demo.cars", city: "Pune", password: pw, role: "client" });
  const c2 = createUser({ name: "Rohan Shah", email: "rohan.shah@demo.cars", city: "Mumbai", password: pw, role: "client" });
  const g1 = createGarage({ name: "Prakash Desai", email: "monsoon@demo.cars", password: pw, garageName: "Monsoon Motors", city: "Pune" });
  const g2 = createGarage({ name: "Sameer Khanna", email: "torque@demo.cars", password: pw, garageName: "Torque House Auto Care", city: "Mumbai" });
  const car = (c, plate, make, model, year, fuel) => Number(run("INSERT INTO vehicles(client_id,plate,plate_key,make,model,year,fuel) VALUES(?,?,?,?,?,?,?)", c, plate, plate.replace(/\W/g, ""), make, model, year, fuel).lastInsertRowid);
  const v1 = car(c1, "MH 12 AB 4821", "Honda", "City", 2019, "Petrol");
  const v2 = car(c2, "MH 01 JK 5562", "Maruti Suzuki", "Baleno", 2020, "Petrol");
  const job = (v, g, type, status, booked, eta, total, tasks) => {
    const id = Number(run("INSERT INTO bookings(vehicle_id,garage_id,service_type,status,concern,booking_date,incoming_date,eta,total) VALUES(?,?,?,?,?,?,?,?,?)", v, g, type, status, type, day(booked), day(booked + 1), day(eta), total).lastInsertRowid);
    run("UPDATE bookings SET code=? WHERE id=?", `ANX-${1000 + id}`, id);
    for (const [t, done] of tasks) run("INSERT INTO service_tasks(booking_id,title,done) VALUES(?,?,?)", id, t, done);
    return id;
  };
  const bill = (j, total, paid, at) => {
    const id = Number(run("INSERT INTO bills(booking_id,total,issued_at) VALUES(?,?,?)", j, total, day(at)).lastInsertRowid);
    run("UPDATE bills SET number=? WHERE id=?", `INV-${1000 + id}`, id);
    if (paid) run("INSERT INTO payments(bill_id,amount,paid_at) VALUES(?,?,?)", id, paid, day(at));
  };
  job(v1, g1, "Periodic service", "in_progress", -4, 3, 5650, [["Vehicle inspection", 1], ["Oil and filter change", 1], ["Brake pad replacement", 0]]);
  bill(job(v1, g1, "Brake fluid service", "delivered", -105, -101, 5900, [["Brake fluid flush", 1]]), 5900, 5900, -101);
  const v3 = car(c1, "MH 12 CD 9104", "Tata", "Nexon", 2022, "Diesel");
  bill(job(v3, g1, "Periodic service", "delivered", -178, -175, 4200, [["Oil and filter change", 1]]), 4200, 4200, -175);
  run("UPDATE vehicles SET next_service_date=? WHERE id=?", day(5), v3);
  bill(job(v2, g2, "Clutch repair", "delivered", -36, -32, 10974, [["Clutch replacement", 1]]), 10974, 10974, -32);
}
seed();
// Vehicles serviced before this feature existed get a date 6 months after their last delivered service.
run("UPDATE vehicles SET next_service_date=(SELECT date(MAX(COALESCE(eta,booking_date)),'+180 days') FROM bookings WHERE vehicle_id=vehicles.id AND status='delivered') WHERE next_service_date IS NULL");

// ---- Notifications ----
const isDemo = (email) => email.endsWith("@demo.cars") || email.endsWith(".invalid");
const nice = (d) => new Date(`${d}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
function notify(userId, kind, title, message, key = null) {
  const u = get("SELECT email,email_opt_in,deleted FROM users WHERE id=?", userId);
  if (!u || u.deleted) return;
  const mail = smtp && u.email_opt_in && !isDemo(u.email) ? "pending" : "none";
  run("INSERT OR IGNORE INTO notifications(user_id,kind,title,message,dedupe,email_state) VALUES(?,?,?,?,?,?)", userId, kind, title, message, key, mail);
}
function remind() {
  const rows = all(`SELECT v.* FROM vehicles v WHERE v.next_service_date IS NOT NULL AND v.next_service_date<=?
    AND NOT EXISTS(SELECT 1 FROM bookings b WHERE b.vehicle_id=v.id AND b.status NOT IN('delivered','cancelled','completed'))`, day(7));
  for (const v of rows) {
    const last = get("SELECT b.*, g.name garage, g.city FROM bookings b JOIN garages g ON g.id=b.garage_id WHERE b.vehicle_id=? AND b.status='delivered' ORDER BY COALESCE(b.delivered_date,b.eta,b.booking_date) DESC LIMIT 1", v.id);
    const days = Math.round((Date.parse(v.next_service_date) - Date.parse(day())) / 86400000);
    const stage = days < 0 ? "overdue" : days === 0 ? "today" : "soon";
    const title = stage === "overdue" ? `Service overdue: ${v.plate}` : stage === "today" ? `Service due today: ${v.plate}` : `Service due in ${days} day${days === 1 ? "" : "s"}: ${v.plate}`;
    const message = [
      `Vehicle number: ${v.plate}`, `Vehicle: ${v.make} ${v.model} (${v.year}, ${v.fuel})`,
      `Last service date: ${last ? nice(last.delivered_date ?? last.eta ?? last.booking_date) : "No record"}`,
      `Last service: ${last ? `${last.service_type} at ${last.garage}, ${last.city}` : "No record"}`,
      `Next service due: ${nice(v.next_service_date)}`,
      `Status: ${days < 0 ? `${-days} days overdue` : days === 0 ? "due today" : `${days} days left`}`,
      "Please book a service in AutoNexa and take your vehicle to the garage."
    ].join("\n");
    notify(v.client_id, "service_due", title, message, `due:${v.id}:${v.next_service_date}:${stage}`);
  }
}
let flushing = false;
async function flushMail() {
  if (!smtp || flushing) return;
  flushing = true;
  try {
    for (const n of all("SELECT n.*, u.email, u.name FROM notifications n JOIN users u ON u.id=n.user_id WHERE n.email_state='pending' AND u.email_opt_in=1 LIMIT 20")) {
      try {
        await sendMail(n.email, n.title, `Hello ${n.name},\n\n${n.message}\n\nYou can turn these emails off under Account in AutoNexa.`);
        run("UPDATE notifications SET email_state='sent' WHERE id=?", n.id);
      } catch (e) {
        console.error("Email failed:", e.message);
        run("UPDATE notifications SET tries=tries+1, email_state=CASE WHEN tries>=2 THEN 'failed' ELSE 'pending' END WHERE id=?", n.id);
      }
    }
  } finally { flushing = false; }
}

// Daily database copy (14 kept) and access logs (180 days).
function maintain() {
  const backups = path.join(dataDir, "backups"), logs = path.join(dataDir, "logs");
  fs.mkdirSync(backups, { recursive: true }); fs.mkdirSync(logs, { recursive: true });
  const target = path.join(backups, `autonexa-${day()}.db`);
  if (!fs.existsSync(target)) db.prepare("VACUUM INTO ?").run(target);
  for (const f of fs.readdirSync(backups).sort().slice(0, -14)) fs.rmSync(path.join(backups, f));
  for (const f of fs.readdirSync(logs)) if (f < `access-${day(-180)}.log`) fs.rmSync(path.join(logs, f));
}
const tick = () => { try { remind(); maintain(); } catch (e) { console.error(e); } flushMail(); };
tick(); setInterval(tick, 3600e3).unref();
setInterval(flushMail, 60000).unref();

// ---- One-time codes ----
const sentAt = new Map();
function startOtp(purpose, email, payload) {
  need((sentAt.get(email) ?? 0) < Date.now() - 60000, "Please wait a minute before asking for another code.", 429);
  sentAt.set(email, Date.now());
  const id = crypto.randomBytes(24).toString("hex"), code = String(crypto.randomInt(0, 1000000)).padStart(6, "0");
  run("DELETE FROM otps WHERE expires<? OR email=?", Date.now(), email);
  run("INSERT INTO otps(id,email,purpose,code_hash,payload,expires) VALUES(?,?,?,?,?,?)", id, email, purpose, sha(id + code), JSON.stringify(payload), Date.now() + 5 * 60000);
  return { otpRequired: true, otpId: id, mail: [email, "Your AutoNexa code", `Your code is ${code}. It works for 5 minutes. Do not share it. If you did not ask for it, ignore this email.`] };
}

// What each role is allowed to see.
function state(user) {
  const g = user.role === "garage" ? get("SELECT id FROM garages WHERE user_id=?", user.id) : null;
  const where = user.role === "admin" ? ["1=1"] : user.role === "client" ? ["v.client_id=?", user.id] : ["b.garage_id=?", g.id];
  const [cond, ...args] = where;
  const jobRows = all(`SELECT b.* FROM bookings b JOIN vehicles v ON v.id=b.vehicle_id WHERE ${cond} ORDER BY b.id DESC`, ...args);
  const tasks = all("SELECT * FROM service_tasks ORDER BY id");
  const billRows = all("SELECT bills.*, COALESCE((SELECT SUM(amount) FROM payments WHERE bill_id=bills.id),0) paid FROM bills ORDER BY id DESC");
  const jobs = jobRows.map((j) => ({
    id: String(j.id), code: j.code, vehicleId: String(j.vehicle_id), garageId: String(j.garage_id), serviceType: j.service_type, status: j.status, concern: j.concern,
    bookingDate: j.booking_date, incomingDate: j.incoming_date, eta: j.eta, total: j.total, deliveredDate: j.delivered_date,
    paid: billRows.find((x) => x.booking_id === j.id)?.paid ?? 0,
    tasks: tasks.filter((t) => t.booking_id === j.id).map((t) => ({ id: String(t.id), title: t.title, done: !!t.done }))
  }));
  const jobIds = new Set(jobRows.map((j) => j.id));
  const vehicleIds = new Set(jobRows.map((j) => j.vehicle_id));
  const lastService = (id) => get("SELECT COALESCE(delivered_date,eta,booking_date) d FROM bookings WHERE vehicle_id=? AND status='delivered' ORDER BY d DESC LIMIT 1", id)?.d ?? null;
  const vehicles = all("SELECT * FROM vehicles ORDER BY id DESC")
    .filter((v) => user.role === "admin" || (user.role === "client" ? v.client_id === user.id : vehicleIds.has(v.id)))
    .map((v) => ({ id: String(v.id), clientId: String(v.client_id), plate: v.plate, make: v.make, model: v.model, year: v.year, fuel: v.fuel, color: v.color, nextService: v.next_service_date, lastService: lastService(v.id), addedOn: v.added_on }));
  const bills = billRows.filter((b) => jobIds.has(b.booking_id)).map((b) => ({ id: String(b.id), number: b.number, jobId: String(b.booking_id), type: "Final invoice", total: b.total, paid: b.paid, issuedAt: b.issued_at,
    payments: all("SELECT amount, paid_at date FROM payments WHERE bill_id=?", b.id) }));
  const garages = all("SELECT g.*, strftime('%Y-%m',u.created_at,'localtime') joined FROM garages g JOIN users u ON u.id=g.user_id ORDER BY g.id").map((x) => ({ id: String(x.id), name: x.name, city: x.city, code: x.code, phone: x.phone, address: x.address, hours: x.hours, services: x.services, joined: x.joined, status: "Verified" }));
  const clients = user.role === "admin" ? all("SELECT id,name,email,phone,city,strftime('%Y-%m',created_at,'localtime') joined FROM users WHERE role='client' AND deleted=0 ORDER BY id").map((c) => ({ ...c, id: String(c.id) })) : [];
  const session = { id: String(user.id), name: user.name, email: user.email, role: user.role, garageId: g ? String(g.id) : undefined, emailOptIn: !!user.email_opt_in, phone: user.phone ?? "", city: user.city ?? "" };
  const notifications = all("SELECT id,title,message,created_at,read FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 50", user.id)
    .map((n) => ({ id: String(n.id), title: n.title, message: n.message, at: n.created_at, read: !!n.read }));
  return { session, vehicles, jobs, bills, garages, clients, notifications };
}

const fails = new Map(); // failed sign-ins per email and address: 5 tries, then a 1 minute wait
const hits = new Map(); // limits sign-in, sign-up and code requests per address
setInterval(() => { hits.clear(); fails.clear(); sentAt.clear(); }, 15 * 60000).unref();
function cookieToken(req) { return /(?:^|; )anx=([a-f0-9]+)/.exec(req.headers.cookie ?? "")?.[1]; }
function currentUser(req) {
  const t = cookieToken(req);
  return t ? get("SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires>?", sha(t), Date.now()) : undefined;
}
function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString("hex");
  run("DELETE FROM sessions WHERE expires<?", Date.now());
  run("INSERT INTO sessions VALUES(?,?,?)", sha(token), userId, Date.now() + 8 * 3600e3);
  res.setHeader("Set-Cookie", `anx=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=28800${PUBLIC ? "; Secure" : ""}`);
}

const NEXT = { requested: ["accepted", "cancelled"], accepted: ["received"], received: ["inspection"], inspection: ["in_progress"], awaiting_approval: ["in_progress"], approved: ["in_progress"], in_progress: ["ready"], waiting_parts: ["ready"], ready: ["delivered"] };

function api(req, res, url, body) {
  const route = `${req.method} ${url}`;
  if (route === "GET /api/health") return { app: "AutoNexa" };
  if (route === "GET /api/meta") return { demo: !PUBLIC, otp: !!smtp, operator };
  if (["POST /api/login", "POST /api/register", "POST /api/verify", "POST /api/email", "POST /api/password"].includes(route)) {
    const n = (hits.get(req.ip) ?? 0) + 1; hits.set(req.ip, n);
    need(n <= 40, "Too many requests. Try again in 15 minutes.", 429);
  }
  const signedIn = (u) => {
    startSession(res, u.id);
    if (u.role === "client") {
      const at = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
      notify(u.id, "signin", "New sign-in to your account", `Your AutoNexa account was signed in on ${at} (IST).\nIf this was not you, contact ${operator.email || "the administrator"}.`);
    }
    return state(u);
  };
  if (route === "POST /api/login") {
    const email = String(body.email ?? "").trim().toLowerCase();
    const key = `${email}|${req.ip}`, f = fails.get(key) ?? { n: 0, until: 0 };
    need(f.until < Date.now(), "Too many attempts. Wait one minute.", 429);
    const u = get("SELECT * FROM users WHERE email=? AND deleted=0", email);
    if (!u || u.role !== body.role || !verify(String(body.password ?? "").slice(0, 200), u.password_hash)) {
      f.n += 1; if (f.n >= 5) { f.n = 0; f.until = Date.now() + 60000; }
      fails.set(key, f);
      return { fail: [401, "Wrong email or password for this portal."] };
    }
    fails.delete(key);
    if (u.role === "admin" && smtp && !isDemo(u.email)) return startOtp("login", u.email, { userId: u.id });
    return signedIn(u);
  }
  if (route === "POST /api/register") {
    need(body.adult === true && body.consent === true, "Please confirm your age and accept the privacy notice.");
    const email = text(body.email, "Email", 200).toLowerCase(), name = text(body.name, "Name"), password = String(body.password ?? "");
    need(/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email), "Enter a valid email.");
    need(password.length >= 8 && password.length <= 200, "Password needs at least 8 characters.");
    need(!get("SELECT 1 FROM users WHERE email=?", email), "That email is already registered.", 409);
    const pending = { name, email, passwordHash: hash(password), optIn: body.emailOptIn === true ? 1 : 0 };
    if (smtp) return startOtp("register", email, pending);
    return signedIn(createClient(pending));
  }
  if (route === "POST /api/verify") {
    const row = get("SELECT * FROM otps WHERE id=? AND expires>?", String(body.otpId ?? ""), Date.now());
    need(row, "That code has expired. Start again.", 401);
    if (sha(row.id + String(body.code ?? "").trim()) !== row.code_hash) {
      run("UPDATE otps SET tries=tries+1 WHERE id=?", row.id);
      run("DELETE FROM otps WHERE tries>=5");
      return { fail: [401, "Wrong code."] };
    }
    run("DELETE FROM otps WHERE id=?", row.id);
    const payload = JSON.parse(row.payload);
    if (row.purpose === "email") {
      need(currentUser(req)?.id === payload.userId, "Please sign in again.", 401);
      need(!get("SELECT 1 FROM users WHERE email=?", row.email), "That email is already registered.", 409);
      run("UPDATE users SET email=? WHERE id=?", row.email, payload.userId);
      return state(get("SELECT * FROM users WHERE id=?", payload.userId));
    }
    if (row.purpose === "register") { need(!get("SELECT 1 FROM users WHERE email=?", row.email), "That email is already registered.", 409); return signedIn(createClient(payload)); }
    return signedIn(get("SELECT * FROM users WHERE id=?", payload.userId));
  }
  if (route === "POST /api/logout") {
    const t = cookieToken(req); if (t) run("DELETE FROM sessions WHERE token_hash=?", sha(t));
    res.setHeader("Set-Cookie", "anx=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
    return { ok: true };
  }
  const user = currentUser(req);
  if (route === "GET /api/state") return user ? state(user) : { session: null };
  need(user, "Please sign in.", 401);
  const only = (role) => need(user.role === role, "Not allowed for this account.", 403);

  if (route === "POST /api/profile") {
    need(user.role !== "admin", "Not available for this account.", 403);
    const optional = (v, label, max) => { const t = String(v ?? "").trim(); need(t.length <= max, `${label} can be up to ${max} characters.`); return t; };
    const name = text(body.name, "Name"), city = optional(body.city, "City", 60), phone = optional(body.phone, "Phone", 20);
    need(!phone || /^\+?[0-9 -]{7,20}$/.test(phone), "Enter a valid phone number.");
    if (user.role === "client") run("UPDATE users SET name=?, city=?, phone=? WHERE id=?", name, city, phone, user.id);
    else {
      const garageName = text(body.garageName, "Garage name"), garageCity = text(body.city, "City", 60);
      run("UPDATE users SET name=?, city=?, phone=? WHERE id=?", name, garageCity, phone, user.id);
      run("UPDATE garages SET name=?, city=?, phone=?, address=?, hours=?, services=? WHERE user_id=?", garageName, garageCity, phone,
        optional(body.address, "Address", 200), optional(body.hours, "Opening hours", 100), optional(body.services, "Services", 300), user.id);
    }
    return state(get("SELECT * FROM users WHERE id=?", user.id));
  } else if (route === "POST /api/email") {
    need(user.role !== "admin", "Not available for this account.", 403);
    if (!verify(String(body.password ?? "").slice(0, 200), user.password_hash)) return { fail: [403, "Password is wrong."] };
    const email = text(body.email, "Email", 200).toLowerCase();
    need(/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) && !isDemo(email), "Enter a valid email.");
    need(!get("SELECT 1 FROM users WHERE email=?", email), "That email is already registered.", 409);
    if (smtp) return startOtp("email", email, { userId: user.id });
    run("UPDATE users SET email=? WHERE id=?", email, user.id);
    return state(get("SELECT * FROM users WHERE id=?", user.id));
  } else if (route === "POST /api/password") {
    if (!verify(String(body.current ?? "").slice(0, 200), user.password_hash)) return { fail: [403, "Current password is wrong."] };
    const next = String(body.next ?? "");
    need(next.length >= 8 && next.length <= 200, "New password needs at least 8 characters.");
    run("UPDATE users SET password_hash=? WHERE id=?", hash(next), user.id);
    run("DELETE FROM sessions WHERE user_id=?", user.id);
    startSession(res, user.id);
    return state(get("SELECT * FROM users WHERE id=?", user.id));
  } else if (route === "POST /api/notifications/read") {
    run("UPDATE notifications SET read=1 WHERE user_id=?", user.id);
  } else if (route === "POST /api/preferences") {
    only("client");
    run("UPDATE users SET email_opt_in=? WHERE id=?", body.emailOptIn === true ? 1 : 0, user.id);
    if (body.emailOptIn !== true) run("UPDATE notifications SET email_state='none' WHERE user_id=? AND email_state='pending'", user.id);
    return state(get("SELECT * FROM users WHERE id=?", user.id));
  } else if (route === "GET /api/export") {
    only("client");
    const mine = state(user);
    return { account: { name: user.name, email: user.email, phone: user.phone, city: user.city, consentGivenAt: user.consent_at }, vehicles: mine.vehicles, serviceJobs: mine.jobs, bills: mine.bills, notifications: mine.notifications };
  } else if (route === "POST /api/account/delete") {
    only("client");
    need(verify(String(body.password ?? "").slice(0, 200), user.password_hash), "Password is wrong.", 403);
    need(!get("SELECT 1 FROM bookings b JOIN vehicles v ON v.id=b.vehicle_id WHERE v.client_id=? AND b.status NOT IN('delivered','cancelled','completed')", user.id), "You have an open service job. Delete the account after it is finished.", 409);
    need(!get("SELECT 1 FROM bills b JOIN bookings j ON j.id=b.booking_id JOIN vehicles v ON v.id=j.vehicle_id WHERE v.client_id=? AND b.total>(SELECT COALESCE(SUM(amount),0) FROM payments WHERE bill_id=b.id)", user.id), "You have an unpaid bill.", 409);
    // Bills stay for accounting; everything that identifies the person is removed.
    run("UPDATE bookings SET concern='Removed' WHERE vehicle_id IN(SELECT id FROM vehicles WHERE client_id=?)", user.id);
    run("UPDATE vehicles SET plate='REMOVED-'||id, plate_key='REMOVED'||id, next_service_date=NULL WHERE client_id=?", user.id);
    run("DELETE FROM notifications WHERE user_id=?", user.id);
    run("DELETE FROM sessions WHERE user_id=?", user.id);
    run("UPDATE users SET name='Deleted user', email='deleted-'||id||'@removed.invalid', phone='', city='', password_hash=?, email_opt_in=0, deleted=1 WHERE id=?", hash(crypto.randomBytes(32).toString("hex")), user.id);
    return { session: null };
  } else if (route === "POST /api/vehicles") {
    only("client");
    const plate = text(body.plate, "Registration number", 20).toUpperCase(), key = plate.replace(/[^A-Z0-9]/g, "");
    need(key.length >= 4, "Enter a valid registration number.");
    need(!get("SELECT 1 FROM vehicles WHERE plate_key=?", key), "This vehicle is already registered.", 409);
    const year = Number(body.year); need(year >= 1950 && year <= 2100, "Enter a valid year.");
    run("INSERT INTO vehicles(client_id,plate,plate_key,make,model,year,fuel,added_on) VALUES(?,?,?,?,?,?,?,?)", user.id, plate, key, text(body.make, "Make"), text(body.model, "Model"), year, text(body.fuel, "Fuel", 20), day());
  } else if (route === "POST /api/bookings") {
    only("client");
    need(get("SELECT 1 FROM vehicles WHERE id=? AND client_id=?", Number(body.vehicleId), user.id), "Choose one of your vehicles.");
    need(get("SELECT 1 FROM garages WHERE id=?", Number(body.garageId)), "Choose a garage.");
    const id = Number(run("INSERT INTO bookings(vehicle_id,garage_id,service_type,concern,booking_date) VALUES(?,?,?,?,?)", Number(body.vehicleId), Number(body.garageId), text(body.serviceType, "Service type"), text(body.concern, "Concern", 500), day()).lastInsertRowid);
    run("UPDATE bookings SET code=? WHERE id=?", `ANX-${1000 + id}`, id);
  } else if (route === "POST /api/garages") {
    only("admin"); createGarage(body);
  } else {
    const m = /^POST \/api\/jobs\/(\d+)\/(status|eta|tasks|toggle|bill|payment|next)$/.exec(route);
    need(m, "Unknown request.", 404);
    only("garage");
    const job = get("SELECT b.* FROM bookings b JOIN garages g ON g.id=b.garage_id WHERE b.id=? AND g.user_id=?", Number(m[1]), user.id);
    need(job, "Job not found.", 404);
    const bill = get("SELECT * FROM bills WHERE booking_id=?", job.id);
    if (m[2] === "next") {
      need(job.status === "delivered", "Set this after the vehicle is delivered.");
      need(/^\d{4}-\d{2}-\d{2}$/.test(body.date) && body.date >= day(), "Pick today or a later date.");
      run("UPDATE vehicles SET next_service_date=? WHERE id=?", body.date, job.vehicle_id);
      remind();
    } else if (m[2] === "status") {
      need(NEXT[job.status]?.includes(body.status), "That status change is not allowed.");
      run("UPDATE bookings SET status=?, incoming_date=COALESCE(incoming_date,?) WHERE id=?", body.status, body.status === "received" ? day() : null, job.id);
      if (body.status === "delivered") run("UPDATE bookings SET delivered_date=? WHERE id=?", day(), job.id);
      if (body.status === "delivered") run("UPDATE vehicles SET next_service_date=? WHERE id=?", day(180), job.vehicle_id);
    } else if (m[2] === "eta") {
      need(/^\d{4}-\d{2}-\d{2}$/.test(body.eta) && body.eta >= job.booking_date, "Pick a date on or after the booking date.");
      run("UPDATE bookings SET eta=? WHERE id=?", body.eta, job.id);
    } else if (m[2] === "tasks") {
      run("INSERT INTO service_tasks(booking_id,title) VALUES(?,?)", job.id, text(body.title, "Work item"));
    } else if (m[2] === "toggle") {
      run("UPDATE service_tasks SET done=1-done WHERE id=? AND booking_id=?", Number(body.taskId), job.id);
    } else if (m[2] === "bill") {
      need(!bill, "A bill already exists for this job.", 409);
      const total = amount(body.total);
      const id = Number(run("INSERT INTO bills(booking_id,total,issued_at) VALUES(?,?,?)", job.id, total, day()).lastInsertRowid);
      run("UPDATE bills SET number=? WHERE id=?", `INV-${1000 + id}`, id);
      run("UPDATE bookings SET total=? WHERE id=?", total, job.id);
    } else {
      need(bill, "Create the bill first.");
      const paid = get("SELECT COALESCE(SUM(amount),0) s FROM payments WHERE bill_id=?", bill.id).s;
      const value = amount(body.amount);
      need(value <= bill.total - paid, "Payment is more than the balance.");
      run("INSERT INTO payments(bill_id,amount,paid_at) VALUES(?,?,?)", bill.id, value, day());
    }
  }
  return state(user);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".ico": "image/x-icon", ".svg": "image/svg+xml" };
function openBrowser() {
  if (process.env.NO_OPEN) return;
  const [cmd, args] = process.platform === "win32" ? ["cmd", ["/c", "start", "", URL_]] : process.platform === "darwin" ? ["open", [URL_]] : ["xdg-open", [URL_]];
  spawn(cmd, args, { stdio: "ignore", detached: true }).on("error", () => {}).unref();
}

const server = http.createServer((req, res) => {
  const url = req.url.split("?")[0];
  // Behind a hosting proxy the visitor's address is the last X-Forwarded-For entry.
  req.ip = (PUBLIC && String(req.headers["x-forwarded-for"] ?? "").split(",").pop().trim()) || req.socket.remoteAddress;
  res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  if (PUBLIC) res.setHeader("Strict-Transport-Security", "max-age=31536000");
  res.on("finish", () => fs.appendFile(path.join(dataDir, "logs", `access-${day()}.log`), `${new Date().toISOString()} ${req.ip} ${req.method} ${url} ${res.statusCode}\n`, () => {}));
  const send = (status, obj) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(obj)); };
  const hosts = [`127.0.0.1:${PORT}`, `localhost:${PORT}`];
  if (PUBLIC) hosts.push(new URL(publicUrl).host);
  if (!hosts.includes(req.headers.host)) return send(403, { error: "Forbidden" });
  if (!url.startsWith("/api/")) {
    const file = path.join(dist, path.normalize(url === "/" ? "index.html" : url));
    if (!file.startsWith(dist + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) return send(404, { error: "Not found" });
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream" });
    return fs.createReadStream(file).pipe(res);
  }
  let raw = "";
  req.on("data", (c) => { raw += c; if (raw.length > 20000) req.destroy(); });
  req.on("end", async () => {
    try {
      if (req.method === "POST") need((req.headers["content-type"] ?? "").startsWith("application/json"), "JSON only.", 415);
      let body = {};
      try { body = JSON.parse(raw || "{}") ?? {}; } catch { need(false, "Invalid request."); }
      db.exec("BEGIN");
      let out;
      try { out = api(req, res, url, body); db.exec("COMMIT"); } catch (e) { db.exec("ROLLBACK"); throw e; }
      if (out.fail) return send(out.fail[0], { error: out.fail[1] });
      if (out.mail) {
        const [to, subject, message] = out.mail; delete out.mail;
        try { await sendMail(to, subject, message); }
        catch (e) { console.error("Email failed:", e.message); sentAt.delete(to); return send(502, { error: "Could not send the code email. Try again shortly." }); }
      }
      send(200, out);
      flushMail();
    } catch (e) {
      if (!e.status) console.error(e);
      send(e.status ?? 500, { error: e.status ? e.message : "Something went wrong on the server." });
    }
  });
});
server.on("error", async (e) => {
  if (e.code === "EADDRINUSE") {
    const running = await fetch(`${URL_}/api/health`).then((r) => r.json()).catch(() => null);
    if (running?.app === "AutoNexa") { openBrowser(); process.exit(0); }
  }
  console.error("AutoNexa could not start:", e.message); process.exit(1);
});
server.listen(PORT, PUBLIC ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`AutoNexa is running at ${PUBLIC ? publicUrl : URL_}\nKeep this window open. Close it to stop AutoNexa.`);
  console.log(smtp ? "Email: on (codes and reminders)" : "Email: off. Run 'Setup Email.bat' to turn on codes and email reminders.");
  if (!PUBLIC) openBrowser();
});
