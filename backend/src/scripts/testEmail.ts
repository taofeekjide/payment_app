import "dotenv/config";
import { sendEmail } from "../services/emailService.js";

async function testEmail() {
  const recipient = process.env.EMAIL_TEST_TO;

  if (!recipient) {
    console.error("EMAIL_TEST_TO is missing from .env");
    process.exitCode = 1;
    return;
  }

  const sent = await sendEmail({
    to: recipient,
    subject: "PayFlow - Email Integration Test",
    text: "Your PayFlow email integration is working successfully.",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: auto; padding: 30px; color: #102033;">
        <div style="background: #102033; padding: 25px; border-radius: 12px; text-align: center;">
          <h1 style="color: #34d399; margin: 0;">PayFlow</h1>
        </div>

        <div style="padding: 25px 5px;">
          <h2>Email integration successful!</h2>
          <p>Your PayFlow application has successfully connected to Brevo SMTP.</p>
          <p>You can now proceed with transactional email notifications.</p>
        </div>

        <p style="color: #64748b; font-size: 12px;">
          This is an automated test email from PayFlow.
        </p>
      </div>
    `,
  });

  if (!sent) {
    console.error("Test email failed.");
    process.exitCode = 1;
    return;
  }

  console.log("Test email sent successfully. Check your inbox.");
}

testEmail().catch((error) => {
  console.error("Test script error:", error);
  process.exitCode = 1;
});
