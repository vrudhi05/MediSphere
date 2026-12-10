import { render } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { ToastProvider } from '../components/Toast'

// Renders `ui` at `path` inside the same providers the real app uses, and adds tiny
// marker pages so tests can check where the app navigated to.
export function renderApp(ui, { path = '/', routes = ['/', '/change-password'] } = {}) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path={path} element={ui} />
            {routes.filter((r) => r !== path).map((r) => <Route key={r} path={r} element={<div>PAGE {r}</div>} />)}
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>,
  )
}

export const saveSession = (s) => {
  localStorage.setItem('ms_session', JSON.stringify(s))
  if (s.token) localStorage.setItem('ms_token', s.token)
}
