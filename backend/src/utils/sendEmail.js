//right now only send email to terminal will make it send real email soon

const nodemailer = require('nodemailer'); //package that actually sends the emails

//connection to brevo using the settings in .env
//port 587 starts as a normal connection then switches to encrypted, thats why secure is false
const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST,
  port: Number(process.env.SMTP_PORT),
  secure: false,
  auth: {
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
  },
});

async function sendEmail({ to, subject, text }) {
  //no email settings in .env so just print it in the terminal instead
  //means anyone can still run the backend without the brevo key
  if (!process.env.SMTP_HOST) {
    console.log('\n----- EMAIL (not really sent yet) -----');
    console.log(`To:      ${to}`);
    console.log(`Subject: ${subject}`);
    console.log(text);
    console.log('---------------------------------------\n');
    return;
  }

  //actually send the email through brevo
  await transporter.sendMail({
    from: process.env.EMAIL_FROM,
    to,
    subject,
    text,
  });
}

module.exports = sendEmail;
