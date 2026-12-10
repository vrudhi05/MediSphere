import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'

vi.mock('../api/client', () => ({
  staffApi: { login: vi.fn(), byId: vi.fn() },
  setUnauthorizedHandler: () => {},
  errorMessage: (e) => e.message || 'Something went wrong',
}))

import { staffApi } from '../api/client'
import { renderApp } from '../test/utils'
import Login, { loginErrorMessage } from './Login'

const httpError = (status) => Object.assign(new Error(`HTTP ${status}`), { response: { status } })

async function fillAndSubmit(email = 'asha@rainbow.com', password = '123456') {
  await userEvent.type(screen.getByLabelText(/work email/i), email)
  await userEvent.type(screen.getByLabelText(/^password/i), password)
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
}

describe('Login page', () => {
  it('shows the sign-in form without demo buttons by default', () => {
    renderApp(<Login />, { path: '/login' })
    expect(screen.getByRole('button', { name: /sign in/i })).toBeInTheDocument()
    expect(screen.queryByText(/demo mode/i)).not.toBeInTheDocument()
  })

  it('goes to the dashboard after a normal login', async () => {
    staffApi.login.mockResolvedValue({ token: 't', role: 'ADMIN', staffId: 'RBW-1', expiresInMillis: 1000000, requirePasswordReset: false })
    staffApi.byId.mockResolvedValue({ firstName: 'A', lastName: 'B' })
    renderApp(<Login />, { path: '/login', routes: ['/'] })
    await fillAndSubmit()
    expect(await screen.findByText('PAGE /')).toBeInTheDocument()
  })

  it('forces a password change when the account still has the generated password', async () => {
    staffApi.login.mockResolvedValue({ token: 't', role: 'DOCTOR', staffId: 'RBW-2', expiresInMillis: 1000000, requirePasswordReset: true })
    staffApi.byId.mockResolvedValue({ firstName: 'A', lastName: 'B' })
    renderApp(<Login />, { path: '/login', routes: ['/', '/change-password'] })
    await fillAndSubmit()
    expect(await screen.findByText('PAGE /change-password')).toBeInTheDocument()
  })

  it('shows "Invalid email or password" for HTTP 401 and stays on the page', async () => {
    staffApi.login.mockRejectedValue(httpError(401))
    renderApp(<Login />, { path: '/login' })
    await fillAndSubmit('asha@rainbow.com', 'wrong')
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password.')
    expect(screen.getByRole('button', { name: /sign in/i })).toBeEnabled()
  })

  it('shows a clear message for a deactivated account (403)', async () => {
    staffApi.login.mockRejectedValue(httpError(403))
    renderApp(<Login />, { path: '/login' })
    await fillAndSubmit()
    expect(await screen.findByRole('alert')).toHaveTextContent(/not allowed to sign in/i)
  })

  it('shows "cannot reach the service" when the gateway is down', async () => {
    staffApi.login.mockRejectedValue(Object.assign(new Error('Cannot reach the service.'), { code: 'ERR_NETWORK' }))
    renderApp(<Login />, { path: '/login' })
    await fillAndSubmit()
    expect(await screen.findByRole('alert')).toHaveTextContent(/cannot reach/i)
  })

  it('can show and hide the typed password', async () => {
    renderApp(<Login />, { path: '/login' })
    const input = screen.getByLabelText(/^password/i)
    expect(input).toHaveAttribute('type', 'password')
    await userEvent.click(screen.getByRole('button', { name: /show/i }))
    await waitFor(() => expect(input).toHaveAttribute('type', 'text'))
  })

  it('maps status codes to friendly messages', () => {
    expect(loginErrorMessage(httpError(401))).toMatch(/invalid email or password/i)
    expect(loginErrorMessage(httpError(400))).toMatch(/enter your email and password/i)
  })
})
