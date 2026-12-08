import nodemailer from "nodemailer";

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

const emailHost = process.env.EMAIL_HOST;
const emailPort = Number(process.env.EMAIL_PORT || 587);
const emailSecure = process.env.EMAIL_SECURE === "true";
const emailUser = process.env.EMAIL_USER;
const emailPassword = process.env.EMAIL_PASSWORD;

const emailFrom =
  process.env.EMAIL_FROM || "PayFlow <notifications@payflow.local>";

const emailConfigured = Boolean(emailHost && emailUser && emailPassword);

const transporter = emailConfigured
  ? nodemailer.createTransport({
      host: emailHost,
      port: emailPort,
      secure: emailSecure,
      auth: {
        user: emailUser,
        pass: emailPassword,
      },
    })
  : null;

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  if (!transporter) {
    console.warn("Email not sent: SMTP configuration is incomplete.");
    return false;
  }

  try {
    await transporter.sendMail({
      from: emailFrom,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    console.log(`Email sent successfully to ${input.to}`);

    return true;
  } catch (error) {
    console.error("Email delivery failed:", error);

    return false;
  }
}
