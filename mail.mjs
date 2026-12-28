import nodemailer from "nodemailer";
import { smtp } from "./config.mjs";

const transport = smtp && nodemailer.createTransport({
  host: smtp.host, port: smtp.port, secure: !smtp.insecure && smtp.port === 465, requireTLS: !smtp.insecure && smtp.port !== 465,
  ignoreTLS: smtp.insecure, auth: smtp.insecure ? undefined : { user: smtp.user, pass: smtp.pass },
  connectionTimeout: 10000, socketTimeout: 15000
});
export const sendMail = (to, subject, text) => transport.sendMail({ from: `"AutoNexa" <${smtp.user}>`, to, subject, text });
