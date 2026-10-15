//right now only send email to terminal will make it send real email soon

//takes who its to, the subject and the message
async function sendEmail({ to, subject, text }) {
  console.log('\n----- EMAIL (not really sent yet) -----');
  console.log(`To:      ${to}`);
  console.log(`Subject: ${subject}`);
  console.log(text);
  console.log('---------------------------------------\n');
}

//lets other files use sendEmail
module.exports = sendEmail;
