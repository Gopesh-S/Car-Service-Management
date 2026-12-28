import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const file = process.env.AUTONEXA_CONFIG || path.join(root, "config.json");
const cfg = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
const env = process.env;

export const PUBLIC = (env.AUTONEXA_MODE || cfg.mode) === "public";
export const PORT = Number(env.PORT || cfg.port || 4317);
export const publicUrl = env.PUBLIC_URL || cfg.publicUrl || "";
export const operator = { name: env.OPERATOR_NAME || cfg.operatorName || "AutoNexa (college project)", email: env.OPERATOR_EMAIL || cfg.operatorEmail || "" };
export const admin = { email: env.ADMIN_EMAIL || "", password: env.ADMIN_PASSWORD || "" };
const user = env.SMTP_USER || cfg.smtp?.user;
const pass = (env.SMTP_PASS || cfg.smtp?.pass || "").replace(/\s/g, "");
export const smtp = user && pass ? { host: env.SMTP_HOST || cfg.smtp?.host || "smtp.gmail.com", port: Number(env.SMTP_PORT || cfg.smtp?.port || 465), user, pass, insecure: env.SMTP_INSECURE === "1" && !PUBLIC } : null;
export const dataDir = env.AUTONEXA_DATA || path.join(root, "data");

if (PUBLIC) {
  const problems = [];
  if (!publicUrl.startsWith("https://")) problems.push("publicUrl must be your https:// address");
  if (!smtp) problems.push("email (SMTP) must be set up, because sign-up and admin sign-in need codes");
  if (!operator.email) problems.push("operatorEmail is needed for privacy requests");
  if (problems.length) { console.error("Cannot start in public mode:\n- " + problems.join("\n- ")); process.exit(1); }
}
