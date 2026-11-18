import { useEffect, useState } from 'react'
import { confirmVerificationCode, sendVerificationCode } from '../api'
import './LoginPage.css' //same card inputs and buttons as the login page
import './VerifyPage.css'

//shown after sign up and after logging in to an account that was never verified
//theres no skip button the only ways out are entering the right code or logging out
export default function VerifyPage({ email, onVerified, onUseDifferentEmail }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState('')
  const [info, setInfo] = useState('')
  const [loading, setLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0) //seconds until "Resend" can be pressed again

  //count the cooldown down by one every second until it reaches 0
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(cooldown - 1), 1000)
    return () => clearTimeout(timer) //stop the timer if the page closes first
  }, [cooldown])

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setInfo('')
    setLoading(true)
    try {
      await confirmVerificationCode(email, code)
      onVerified()
    } catch (err) {
      setError(err.message) //"incorrect code 4 attempts left or "this code has expired"
    } finally {
      setLoading(false)
    }
  }

  async function handleResend() {
    setError('')
    setInfo('')
    try {
      await sendVerificationCode(email)
      setInfo('A new code is on its way. Check your inbox (and junk folder).')
      setCode('')
      setCooldown(60) //the backend only allows one code per minute anyway
    } catch (err) {
      //the backend says "please wait 42 seconds before requesting a new code"
      //use that number for the countdown so the button and the backend agree
      const seconds = Number(err.message.match(/(\d+) seconds/)?.[1])
      if (err.status === 429 && seconds) {
        setInfo('We sent you a code less than a minute ago. Check your inbox (and junk folder).')
        setCooldown(seconds)
      } else {
        setError(err.message)
      }
    }
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="auth-brand">Campus Events</p>
        <h1 className="auth-title">Check your email</h1>
        <p className="auth-subtitle">
          We sent a 6-digit code to <strong>{email}</strong>. Enter it below to finish creating your account.
        </p>

        <form onSubmit={handleSubmit} noValidate>
          <label className="auth-label" htmlFor="code">
            Verification code
          </label>
          {/*numeric number keypad on phones one time code phones can offer to fill
            in the code from the email,and the onChange strips anything that isnt a digit */}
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

          {info && <p className="verify-info">{info}</p>}
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="auth-submit" disabled={loading || code.length !== 6}>
            {loading ? 'Checking…' : 'Verify email'}
          </button>
        </form>

        <div className="verify-actions">
          <button type="button" className="auth-link" onClick={handleResend} disabled={cooldown > 0}>
            {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
          </button>
          <button type="button" className="auth-link" onClick={onUseDifferentEmail}>
            Use a different email
          </button>
        </div>
      </div>
    </main>
  )
}
