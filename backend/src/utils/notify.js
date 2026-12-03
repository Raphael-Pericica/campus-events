//tells people about something: an in app notification + an email
//used for event changes, cancellations, waitlist spots, reminders and organiser applications
//a failed email never fails the request, the in app notification is still there

const sendEmail = require('./sendEmail');
const notificationStore = require('../stores/notificationStore');

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

//same look as the verification email
function noticeEmail(title, body) {
  const text = ['Campus Events', '', title, '', body].join('\n');
  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#006778;padding:24px 32px;"><span style="color:#ffffff;font-size:22px;font-weight:700;">Campus Events</span></td></tr>
        <tr><td style="padding:32px;color:#1f2937;">
          <p style="margin:0 0 12px;font-size:18px;font-weight:600;">${escapeHtml(title)}</p>
          <p style="margin:0;font-size:15px;line-height:1.5;color:#4b5563;white-space:pre-line;">${escapeHtml(body)}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { text, html };
}

async function notify(emails, { title, body, eventId = null }) {
  const unique = [...new Set(emails)];
  const { text, html } = noticeEmail(title, body);

  await Promise.all(
    unique.map(async (email) => {
      await notificationStore.addNotification(email, { title, body, eventId });
      try {
        await sendEmail({ to: email, subject: title, text, html });
      } catch (err) {
        console.error(`could not email ${email}:`, err.message);
      }
    }),
  );
}

module.exports = notify;
