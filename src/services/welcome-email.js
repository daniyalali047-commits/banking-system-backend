import nodemailer from "nodemailer";

const transporter = nodemailer.createTransport({
  host: "smtp.gmail.com",
  secure: false, // STARTTLS
  auth: {
    user: process.env.APP_USER,
    pass: process.env.APP_PASS
  },
});

transporter.verify((err) => {
  if (err) {
    console.error("Verification failed:", err.message);
  } else {
    console.log("Email Server is ready to take our messages");
  }
});

export async function sendWelcomeEmail(userEmail, username, otp) {
  const info = await transporter.sendMail({
    from: `"Banking System" <${process.env.APP_USER?.trim()}>`,
    to: userEmail,
    subject: "Welcome to Banking System – Verify Your Account",
    text: `Hi ${username}, welcome to Banking System! Your verification OTP is ${otp}. It expires in 10 minutes.`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 500px; margin: 20px auto; padding: 20px; border: 1px solid #e0e0e0; border-radius: 8px;">
        <h2 style="color: #0a2540; margin-top: 0;">Banking System</h2>
        <p>Hi <strong>${username}</strong>,</p>
        <p>Welcome to <strong>Banking System</strong>! Use the verification code below to verify your account:</p>
        <div style="font-size: 24px; font-weight: bold; letter-spacing: 6px; background: #f4f6f9; padding: 12px 18px; border-radius: 6px; display: inline-block; margin: 12px 0;">
          ${otp}
        </div>
        <p style="font-size: 13px; color: #555;">This OTP expires in 10 minutes.</p>
        <p style="color: #666; font-size: 13px; margin-top: 24px;">If you didn't create this account, please ignore this email.</p>
      </div>
    `,
  });

  console.log("Message sent: %s", info.messageId);
  return info;
}

export async function sendTransactionCompleteEmail({
  fromAccount,
  fromName,
  fromEmail,
  toAccount,
  toName,
  toEmail,
  amount,
  transactionId,
  currency = "PKR",
}) {
  const formattedAmount = Number(amount).toLocaleString();
  const subject = `Transaction Completed - ${currency} ${formattedAmount}`;

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
      <h2>Transaction Completed</h2>
      <p>Hello ${toName || "Customer"}, you have received a transfer.</p>
      <table cellpadding="6" cellspacing="0" border="0" style="border-collapse: collapse;">
        <tr><td><strong>Transaction ID:</strong></td><td>${transactionId}</td></tr>
        <tr><td><strong>Amount:</strong></td><td>${currency} ${formattedAmount}</td></tr>
        <tr><td><strong>Status:</strong></td><td>COMPLETED</td></tr>
      </table>
      <h3>Sender</h3>
      <table cellpadding="6" cellspacing="0" border="0" style="border-collapse: collapse;">
        <tr><td><strong>Account ID:</strong></td><td>${fromAccount}</td></tr>
        <tr><td><strong>Name:</strong></td><td>${fromName || "N/A"}</td></tr>
        <tr><td><strong>Email:</strong></td><td>${fromEmail || "N/A"}</td></tr>
      </table>
      <h3>Receiver</h3>
      <table cellpadding="6" cellspacing="0" border="0" style="border-collapse: collapse;">
        <tr><td><strong>Account ID:</strong></td><td>${toAccount}</td></tr>
        <tr><td><strong>Name:</strong></td><td>${toName || "N/A"}</td></tr>
        <tr><td><strong>Email:</strong></td><td>${toEmail || "N/A"}</td></tr>
      </table>
    </div>
  `;

  return transporter.sendMail({
    from: `"Banking System" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject,
    html,
  });
}

export const sendTransactionFailedEmail = async ({
  toEmail,
  amount,
  reason,
  currency = "PKR",
}) => {
  const formattedAmount = Number(amount).toLocaleString();
  const subject = `Transaction Failed - ${currency} ${formattedAmount}`;

  const html = `
    <div style="font-family: Arial, sans-serif; line-height: 1.5; color: #222;">
      <h2>Transaction Failed</h2>
      <p>We were unable to complete your transaction. No funds were settled.</p>
      <p><strong>Reason:</strong> ${reason}</p>
      <p><strong>Amount:</strong> ${currency} ${formattedAmount}</p>
      <p><strong>Status:</strong> FAILED</p>
    </div>
  `;

  return transporter.sendMail({
    from: `"Banking Support" <${process.env.EMAIL_USER}>`,
    to: toEmail,
    subject,
    html,
  });
}