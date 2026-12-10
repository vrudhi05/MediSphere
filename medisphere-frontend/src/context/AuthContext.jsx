import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { staffApi, setUnauthorizedHandler } from '../api/client'

// Roles the backend can return from POST /staff/login: ADMIN, RECEPTIONIST, DOCTOR
// (anything else, e.g. NURSE, signs in but only sees the dashboard).
export const ROLES = ['ADMIN', 'RECEPTIONIST', 'DOCTOR']

// Demo buttons on the sign-in page are off unless you build with VITE_ENABLE_DEMO=true.
export const DEMO_ENABLED = import.meta.env.VITE_ENABLE_DEMO === 'true'

const SESSION_KEY = 'ms_session'
const TOKEN_KEY = 'ms_token'

const AuthContext = createContext(null)

function clearStorage() {
  localStorage.removeItem(SESSION_KEY)
  localStorage.removeItem(TOKEN_KEY)
}

// A saved session is only trusted if it has not expired (the JWT lives for expiresInMillis).
function loadSession() {
  try {
    const s = JSON.parse(localStorage.getItem(SESSION_KEY))
    if (!s) return null
    if (s.expiresAt && Date.now() >= s.expiresAt) { clearStorage(); return null }
    return s
  } catch {
    return null
  }
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(loadSession)

  const save = useCallback((s) => {
    setSession(s)
    localStorage.setItem(SESSION_KEY, JSON.stringify(s))
    if (s.token) localStorage.setItem(TOKEN_KEY, s.token)
  }, [])

  const logout = useCallback(() => {
    setSession(null)
    clearStorage()
  }, [])

  // Real login: POST /staff/login. Returns the session so the caller can react to requirePasswordReset.
  const login = useCallback(async (email, password) => {
    const res = await staffApi.login(email.trim(), password)
    const base = {
      token: res.token,
      role: String(res.role || '').toUpperCase(),
      staffId: res.staffId,
      email: email.trim(),
      name: email.trim(),
      requirePasswordReset: !!res.requirePasswordReset,
      expiresAt: res.expiresInMillis ? Date.now() + res.expiresInMillis : null,
      demo: false,
    }
    save(base)
    // Show the person's real name instead of their e-mail (best effort).
    try {
      const me = await staffApi.byId(res.staffId)
      const next = { ...base, name: `${me.firstName} ${me.lastName}` }
      save(next)
      return next
    } catch {
      return base
    }
  }, [save])

  // Called after a successful change-password: the "must change" flag is cleared.
  const passwordChanged = useCallback(() => {
    setSession((cur) => {
      if (!cur) return cur
      const next = { ...cur, requirePasswordReset: false }
      localStorage.setItem(SESSION_KEY, JSON.stringify(next))
      return next
    })
  }, [])

  // Demo login - only available when VITE_ENABLE_DEMO=true
  const demoLogin = (role) => save({ token: null, role, staffId: 'DEMO', name: `Demo ${role.toLowerCase()}`, requirePasswordReset: false, demo: true })

  // 401 from any API call (other than sign-in) => the token is no longer valid.
  useEffect(() => { setUnauthorizedHandler(() => logout()) }, [logout])

  // Sign out automatically when the token expires.
  useEffect(() => {
    if (!session?.expiresAt) return undefined
    const ms = session.expiresAt - Date.now()
    if (ms <= 0) { logout(); return undefined }
    const t = setTimeout(logout, Math.min(ms, 2 ** 31 - 1))
    return () => clearTimeout(t)
  }, [session, logout])

  return <AuthContext.Provider value={{ session, login, demoLogin, logout, passwordChanged }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
