import { useEffect, useState } from 'react'
import { forgotPassword, resetPassword } from '../api'
import './LoginPage.css' //same card inputs and buttons as the login page
import './VerifyPage.css' //the big code box and the blue info box

//   1. 'email' -> they type their email and we ask the backend to send a reset code
//   2. 'reset' -> they type the code and a new password
// when it works onPasswordReset(email) is called and App goes back to the login page
export default function ForgotPasswordPage({ onBack, onPasswordReset }) {
  const [step, setStep] = useState('email')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0) // seconds until "Resend code" works again

  // Count the cooldown down by one every second until it reaches 0.
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  //step 1, and also "resend code" ask the backend to email a code
  async function sendCode() {
    setError('')
    setLoading(true)
    try {
      //same message whether or not the account exists
      //if that email has an account, a reset code has been sent"
      const message = await forgotPassword(email)
      setInfo(`${message}. Check your inbox (and junk folder).`)
      setStep('reset')
      setCooldown(60) //the backend wont send another code within a minute anyway
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleEmailSubmit(event) {
    event.preventDefault()
    await sendCode()
  }

  //check the code and save the new password
  async function handleResetSubmit(event) {
    event.preventDefault()
    setError('')
    setLoading(true)
    try {
      await resetPassword(email, code, newPassword)
      onPasswordReset(email.trim().toLowerCase())
    } catch (err) {
      setError(err.message) //"incorrect code. 4 attempt left"
    } finally {
      setLoading(false)
    }
  }

  function useDifferentEmail() {
    setStep('email')
    setCode('')
    setNewPassword('')
    setError('')
    setInfo('')
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="auth-brand">Campus Events</p>

        {step === 'email' ? (
          <>
            <h1 className="auth-title">Reset your password</h1>
            <p className="auth-subtitle">Enter your @mumail.ie email and we'll send you a 6-digit code.</p>

            <form onSubmit={handleEmailSubmit} noValidate>
              <label className="auth-label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                className="auth-input"
                type="email"
                autoComplete="email"
                placeholder="you@mumail.ie"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />

              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

              <button type="submit" className="auth-submit" disabled={loading || !email.trim()}>
                {loading ? 'Sending…' : 'Send code'}
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className="auth-title">Choose a new password</h1>
            <p className="auth-subtitle">
              Enter the code sent to <strong>{email.trim().toLowerCase()}</strong> and your new password.
            </p>

            <form onSubmit={handleResetSubmit} noValidate>
              <label className="auth-label" htmlFor="code">
                Reset code
              </label>
              {/* numeric keypad on phones, phones can offer the code from the email, digits only */}
              <input
                id="code"
                className="auth-input verify-code"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="123456"
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                required
              />

              <label className="auth-label" htmlFor="new-password">
                New password
              </label>
              <div className="auth-password">
                <input
                  id="new-password"
                  className="auth-input"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  aria-describedby="new-password-hint"
                  required
                />
                <button
                  type="button"
                  className="auth-show"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
              <p id="new-password-hint" className="auth-hint">
                At least 8 characters.
              </p>

              {info && !error && <p className="verify-info">{info}</p>}
              {error && (
                <p className="auth-error" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                className="auth-submit"
                disabled={loading || code.length !== 6 || !newPassword}
              >
                {loading ? 'Saving…' : 'Set new password'}
              </button>
            </form>

            <div className="verify-actions">
              <button type="button" className="auth-link" onClick={sendCode} disabled={cooldown > 0 || loading}>
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </button>
              <button type="button" className="auth-link" onClick={useDifferentEmail}>
                Use a different email
              </button>
            </div>
          </>
        )}

        <p className="auth-switch">
          Remembered it?{' '}
          <button type="button" className="auth-link" onClick={onBack}>
            Back to log in
          </button>
        </p>
      </div>
    </main>
  )
}
