import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth, ROLES, DEMO_ENABLED } from '../context/AuthContext'
import { errorMessage } from '../api/client'
import { Field } from '../components/ui'

// Turns the backend's answer into something a receptionist understands.
export function loginErrorMessage(err) {
  const status = err.response?.status
  if (status === 401) return 'Invalid email or password.'
  if (status === 403) return 'This account is not allowed to sign in. Please contact the administrator.'
  if (status === 400) return 'Please enter your email and password.'
  return errorMessage(err)
}

export default function Login() {
  const { login, demoLogin } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const s = await login(email, password)
      // First sign-in with the generated password: choose a new one before anything else.
      navigate(s.requirePasswordReset ? '/change-password' : '/', { replace: true })
    } catch (err) {
      setError(loginErrorMessage(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login">
      <section className="login-art">
        <div className="brand">
          <span className="brand-mark">M</span>
          <div><strong>MediSphere</strong><small>Rainbow Hospitals</small></div>
        </div>
        <div>
          <h1>Every ward, one view.</h1>
          <p>Patients, appointments, rooms and staff for the whole hospital, in one place.</p>
        </div>
        <small>Hospital management system</small>
      </section>

      <section className="login-form">
        <div className="login-box">
          <h2>Sign in</h2>
          {error && <div className="banner err" role="alert">{error}</div>}
          <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
            <Field label="Work email">
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" autoFocus />
            </Field>
            <Field label="Password">
              <div className="pw-row">
                <input type={show ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                <button type="button" className="btn small ghost" onClick={() => setShow((v) => !v)} aria-pressed={show}>{show ? 'Hide' : 'Show'}</button>
              </div>
            </Field>
            <button className="btn" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          </form>
          <p className="hint" style={{ marginTop: 14 }}>
            New here? Your administrator creates your account and gives you a temporary password.
            Forgot it? Ask the administrator to register you again or reset it.
          </p>

          {DEMO_ENABLED && (
            <div className="demo">
              <p>Demo mode (no backend login). Explore the app as:</p>
              <div className="demo-row">
                {ROLES.map((r) => (
                  <button key={r} className="btn small ghost" onClick={() => demoLogin(r)}>
                    {r.charAt(0) + r.slice(1).toLowerCase()}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
