import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

let unauthorizedHandler
vi.mock('../api/client', () => ({
  staffApi: { login: vi.fn(), byId: vi.fn() },
  setUnauthorizedHandler: (fn) => { unauthorizedHandler = fn },
  errorMessage: (e) => e.message,
}))

import { staffApi } from '../api/client'
import { AuthProvider, useAuth } from './AuthContext'

function Probe() {
  const { session, login, logout, passwordChanged } = useAuth()
  return (
    <div>
      <p data-testid="who">{session ? `${session.name}|${session.role}|${session.requirePasswordReset}` : 'signed-out'}</p>
      <button onClick={() => login('asha@rainbow.com', '123456').catch(() => {})}>login</button>
      <button onClick={passwordChanged}>changed</button>
      <button onClick={logout}>logout</button>
    </div>
  )
}
const setup = () => render(<AuthProvider><Probe /></AuthProvider>)

beforeEach(() => {
  staffApi.login.mockResolvedValue({ token: 'jwt.token.sig', role: 'doctor', staffId: 'RBW-00001', expiresInMillis: 3600000, requirePasswordReset: true })
  staffApi.byId.mockResolvedValue({ firstName: 'Asha', lastName: 'Rao' })
})

describe('AuthContext', () => {
  it('starts signed out', () => {
    setup()
    expect(screen.getByTestId('who')).toHaveTextContent('signed-out')
  })

  it('login stores the token, upper-cases the role and loads the real name', async () => {
    setup()
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(screen.getByTestId('who')).toHaveTextContent('Asha Rao|DOCTOR|true'))
    expect(localStorage.getItem('ms_token')).toBe('jwt.token.sig')
    expect(staffApi.login).toHaveBeenCalledWith('asha@rainbow.com', '123456')
  })

  it('keeps working (shows the e-mail) if the name lookup fails', async () => {
    staffApi.byId.mockRejectedValue(new Error('down'))
    setup()
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(screen.getByTestId('who')).toHaveTextContent('asha@rainbow.com|DOCTOR'))
  })

  it('a failed login leaves the user signed out', async () => {
    staffApi.login.mockRejectedValue(new Error('401'))
    setup()
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(staffApi.login).toHaveBeenCalled())
    expect(screen.getByTestId('who')).toHaveTextContent('signed-out')
    expect(localStorage.getItem('ms_token')).toBeNull()
  })

  it('passwordChanged clears the must-change flag', async () => {
    setup()
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(screen.getByTestId('who')).toHaveTextContent('|true'))
    await userEvent.click(screen.getByText('changed'))
    expect(screen.getByTestId('who')).toHaveTextContent('|false')
  })

  it('logout removes the session and the token', async () => {
    setup()
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(localStorage.getItem('ms_token')).toBeTruthy())
    await userEvent.click(screen.getByText('logout'))
    expect(screen.getByTestId('who')).toHaveTextContent('signed-out')
    expect(localStorage.getItem('ms_token')).toBeNull()
    expect(localStorage.getItem('ms_session')).toBeNull()
  })

  it('ignores a saved session that has already expired', () => {
    localStorage.setItem('ms_session', JSON.stringify({ role: 'ADMIN', name: 'Old', expiresAt: Date.now() - 1000 }))
    setup()
    expect(screen.getByTestId('who')).toHaveTextContent('signed-out')
  })

  it('restores a still-valid saved session after a page refresh', () => {
    localStorage.setItem('ms_session', JSON.stringify({ role: 'ADMIN', name: 'Sinchana', requirePasswordReset: false, expiresAt: Date.now() + 60000 }))
    setup()
    expect(screen.getByTestId('who')).toHaveTextContent('Sinchana|ADMIN|false')
  })

  it('signs out when the API reports 401 (token rejected)', async () => {
    setup()
    await userEvent.click(screen.getByText('login'))
    await waitFor(() => expect(localStorage.getItem('ms_token')).toBeTruthy())
    act(() => unauthorizedHandler())
    expect(screen.getByTestId('who')).toHaveTextContent('signed-out')
  })
})
