import nodemailer from "nodemailer";

type SendEmailInput = {
  to: string;
  subject: string;
  html: string;
  text?: string;
};

const { EMAIL_HOST, EMAIL_USER, EMAIL_PASSWORD, EMAIL_FROM } = process.env;

const EMAIL_PORT = Number(process.env.EMAIL_PORT || 587);

const emailConfigured = Boolean(
  EMAIL_HOST && EMAIL_USER && EMAIL_PASSWORD && EMAIL_FROM,
);

const transporter = emailConfigured
  ? nodemailer.createTransport({
      host: EMAIL_HOST,
      port: EMAIL_PORT,
      secure: false,
      requireTLS: true,

      auth: {
        user: EMAIL_USER,
        pass: EMAIL_PASSWORD,
      },

      tls: {
        minVersion: "TLSv1.2",
      },

      connectionTimeout: 30000,
      greetingTimeout: 30000,
      socketTimeout: 60000,

      pool: false,
    })
  : null;

export async function sendEmail(input: SendEmailInput): Promise<boolean> {
  if (!transporter) {
    console.error("Email service is not properly configured.");
    return false;
  }

  try {
    await transporter.sendMail({
      from: EMAIL_FROM,
      to: input.to,
      subject: input.subject,
      text: input.text,
      html: input.html,
    });

    console.log(`Email successfully sent to ${input.to}`);

    return true;
  } catch (error) {
    console.error("Email delivery failed:", error);

    return false;
  }
}
