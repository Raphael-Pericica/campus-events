import { useState } from 'react'
import { login, register, sendVerificationCode } from '../api'
import './LoginPage.css'

//one page for both logging in and creating an account, since the form is the same

//onForgotPassword opens the forgot password screen initialEmail and notice are used when
//coming back from it, so the email is filled in and they see "password updated".
export default function LoginPage({ onLoggedIn, onForgotPassword, onBack, initialEmail = '', notice = '' }) {
  const [mode, setMode] = useState('login') // 'login' or 'register'
  const [email, setEmail] = useState(initialEmail)
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const isLogin = mode === 'login'

  async function handleSubmit(event) {
    event.preventDefault() //stop the browser reloading the page
    setError('')
    setLoading(true)
    try {
      const user = isLogin ? await login(email, password) : await register(email, password)


      if (!user.verified) {
        await sendVerificationCode(user.email).catch(() => {})
      }

      onLoggedIn(user)
    } catch (err) {
      setError(err.message) //the backends message, "incorrect email or password"
    } finally {
      setLoading(false)
    }
  }

  function switchMode() {
    setMode(isLogin ? 'register' : 'login')
    setError('')
  }

  return (
    <main className="auth-page">
      <div className="auth-card">
        <p className="auth-brand">Campus Events</p>
        <h1 className="auth-title">{isLogin ? 'Log in' : 'Create your account'}</h1>
        <p className="auth-subtitle">
          {isLogin ? 'Welcome back. Use your Maynooth student email.' : 'Sign up with your @mumail.ie email.'}
        </p>

        <form onSubmit={handleSubmit} noValidate>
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

          <label className="auth-label" htmlFor="password">
            Password
          </label>
          <div className="auth-password">
            <input
              id="password"
              className="auth-input"
              type={showPassword ? 'text' : 'password'}
              autoComplete={isLogin ? 'current-password' : 'new-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              aria-describedby={isLogin ? undefined : 'password-hint'}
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
          {!isLogin && (
            <p id="password-hint" className="auth-hint">
              At least 8 characters.
            </p>
          )}
          {isLogin && (
            <p className="auth-forgot">
              <button type="button" className="auth-link" onClick={onForgotPassword}>
                Forgot password?
              </button>
            </p>
          )}

          {notice && !error && <p className="auth-notice">{notice}</p>}

          {/*role="alert" makes screen readers announce the error as soon as it appears*/}
          {error && (
            <p className="auth-error" role="alert">
              {error}
            </p>
          )}

          <button type="submit" className="auth-submit" disabled={loading}>
            {loading ? 'Please wait…' : isLogin ? 'Log in' : 'Create account'}
          </button>
        </form>

        <p className="auth-switch">
          {isLogin ? "Don't have an account?" : 'Already have an account?'}{' '}
          <button type="button" className="auth-link" onClick={switchMode}>
            {isLogin ? 'Create one' : 'Log in'}
          </button>
        </p>
        {onBack && (
          <p className="auth-switch">
            <button type="button" className="auth-link" onClick={onBack}>
              Back to home
            </button>
          </p>
        )}
      </div>
    </main>
  )
}
