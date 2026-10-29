//builds the verification email

function verificationEmail(code, minutes) {
  const subject = 'Your Campus Events verification code';

  const text = [
    'Campus Events',
    '',
    `Your verification code is: ${code}`,
    '',
    `It expires in ${minutes} minutes.`,
    '',
    "If you didn't ask for this code you can ignore this email.",
  ].join('\n');

  //email body
  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#1e3a5f;padding:24px 32px;">
              <span style="color:#ffffff;font-size:22px;font-weight:700;">Campus Events</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#1f2937;">
              <p style="margin:0 0 8px;font-size:18px;font-weight:600;">Verify your email</p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#4b5563;">
                Enter this code in the app to verify your email address.
              </p>
              <div style="background:#f3f4f6;border-radius:8px;padding:20px;text-align:center;">
                <span style="font-size:34px;font-weight:700;letter-spacing:8px;color:#1e3a5f;font-family:Consolas,Courier New,monospace;">${code}</span>
              </div>
              <p style="margin:24px 0 0;font-size:14px;color:#6b7280;">
                This code expires in <strong>${minutes} minutes</strong>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#9ca3af;">
              If you didn't ask for this code you can ignore this email, nobody can verify your email without it.<br>
              Campus Events &middot; a student project at Maynooth University
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

//builds the password reset email same design as the verification
function resetEmail(code, minutes) {
  const subject = 'Your Campus Events password reset code';

  const text = [
    'Campus Events',
    '',
    `Your password reset code is: ${code}`,
    '',
    `It expires in ${minutes} minutes.`,
    '',
    "If you didn't ask to reset your password you can ignore this email, your password won't change.",
  ].join('\n');

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#f3f4f6;font-family:Segoe UI,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f3f4f6;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:12px;overflow:hidden;">
          <tr>
            <td style="background:#1e3a5f;padding:24px 32px;">
              <span style="color:#ffffff;font-size:22px;font-weight:700;">Campus Events</span>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;color:#1f2937;">
              <p style="margin:0 0 8px;font-size:18px;font-weight:600;">Reset your password</p>
              <p style="margin:0 0 24px;font-size:15px;line-height:1.5;color:#4b5563;">
                Enter this code in the app to choose a new password.
              </p>
              <div style="background:#f3f4f6;border-radius:8px;padding:20px;text-align:center;">
                <span style="font-size:34px;font-weight:700;letter-spacing:8px;color:#1e3a5f;font-family:Consolas,Courier New,monospace;">${code}</span>
              </div>
              <p style="margin:24px 0 0;font-size:14px;color:#6b7280;">
                This code expires in <strong>${minutes} minutes</strong>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding:20px 32px;border-top:1px solid #e5e7eb;font-size:12px;line-height:1.5;color:#9ca3af;">
              If you didn't ask to reset your password you can ignore this email, your password won't change.<br>
              Campus Events &middot; a student project at Maynooth University
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

  return { subject, text, html };
}

module.exports = { verificationEmail, resetEmail };
