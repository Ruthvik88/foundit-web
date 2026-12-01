const nodemailer = require('nodemailer');

let transporter;

function initEmailTransporter() {
  if (process.env.SMTP_URL) {
    transporter = nodemailer.createTransport(process.env.SMTP_URL);
  } else if (process.env.SENDGRID_API_KEY) {
    transporter = nodemailer.createTransport({
      host: 'smtp.sendgrid.net',
      port: 587,
      requireTLS: true,
      auth: { user: 'apikey', pass: process.env.SENDGRID_API_KEY },
    });
  } else if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
    transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: { user: process.env.EMAIL_USER, pass: process.env.EMAIL_PASS },
    });
  }
}

async function sendEmail(to, subject, text) {
  if (!transporter) return false;
  await transporter.sendMail({
    from: process.env.EMAIL_USER || 'noreply@campusclaim.app',
    to: { address: to }, subject, text,
    signal: AbortSignal.timeout(15000),
  });
  return true;
}

function sendVerificationCode(email, code) {
  return sendEmail(email, 'Verify your email for FoundIt notifications',
    `Your FoundIt verification code is:\n\n${code}\n\nIt expires in 15 minutes. If you did not request it, you can ignore this email.`);
}

function sendClaimNotification(email, title, claimerName) {
  return sendEmail(email, 'A FoundIt report has a verified claim',
    `${claimerName} verified their claim on “${title}”. Open FoundIt and go to Claim Activity to arrange the handoff.`);
}

module.exports = { initEmailTransporter, sendVerificationCode, sendClaimNotification };
