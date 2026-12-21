import nodemailer from "nodemailer";
import { Resend } from "resend";
import { getEnv } from "./env";

export interface EmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(msg: EmailMessage): Promise<{ ok: boolean; id?: string }> {
  const env = getEnv();

  if (env.MAIL_PROVIDER === "resend" && env.RESEND_API_KEY) {
    const resend = new Resend(env.RESEND_API_KEY);
    const { data, error } = await resend.emails.send({
      from: env.EMAIL_FROM,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    if (error) {
      console.error("[mailer] Resend error:", error.message);
      return { ok: false };
    }
    return { ok: true, id: data?.id };
  }

  if (env.MAIL_PROVIDER === "smtp") {
    const transport = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: false,
    });
    const info = await transport.sendMail({
      from: env.EMAIL_FROM,
      to: msg.to,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    });
    return { ok: true, id: info.messageId };
  }

  // Console fallback for offline dev
  console.log(`[mailer:console] To=${msg.to} Subject="${msg.subject}"\n${msg.text}`);
  return { ok: true, id: "console" };
}
