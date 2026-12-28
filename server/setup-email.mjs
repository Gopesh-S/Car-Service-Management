// Run "Setup Email.bat": saves your Gmail sending account to config.json and sends a test email.
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import nodemailer from "nodemailer";
import { root } from "./config.mjs";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
console.log("You need a Gmail App Password (Google Account > Security > 2-Step Verification > App passwords).\nDo NOT type your normal Gmail password.\n");
const user = (await rl.question("Gmail address: ")).trim();
const pass = (await rl.question("16-letter App Password: ")).replace(/\s/g, "");
const operatorName = (await rl.question("Your name or project name (shown in the privacy notice): ")).trim();
rl.close();
try {
  const t = nodemailer.createTransport({ host: "smtp.gmail.com", port: 465, secure: true, auth: { user, pass } });
  await t.sendMail({ from: user, to: user, subject: "AutoNexa test email", text: "Email is set up. AutoNexa can now send codes and reminders." });
  const file = path.join(root, "config.json");
  const old = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {};
  fs.writeFileSync(file, JSON.stringify({ ...old, smtp: { user, pass }, operatorName: operatorName || old.operatorName, operatorEmail: old.operatorEmail || user }, null, 2));
  console.log("\nSuccess. Check your inbox, then restart AutoNexa.");
} catch (e) {
  console.log("\nIt did not work, so nothing was saved:", e.message);
}
