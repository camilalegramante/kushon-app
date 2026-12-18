import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { mockApi, ok, refused } from '../test/mockApi';
import { CONNECTION_ERROR } from '../utils/errors';
import { AuthProvider, useAuth } from './AuthContext';

const user = { id: '1', name: 'Ana', email: 'ana@example.com', roles: ['USER'] };
const session = ok({ access_token: 'abc', user });

async function renderAuth() {
  const { result } = renderHook(() => useAuth(), { wrapper: AuthProvider });
  await waitFor(() => expect(result.current.loading).toBe(false));
  return result;
}

describe('AuthContext', () => {
  it('logs in and keeps the token', async () => {
    const { requests } = mockApi({ 'POST /auth/login': session, 'GET /auth/me': ok(user) });
    const auth = await renderAuth();

    await act(() => auth.current.login('ana@example.com', 'secret'));

    expect(requests[0]).toEqual({
      route: 'POST /auth/login',
      headers: { 'Content-Type': 'application/json' },
      body: { email: 'ana@example.com', password: 'secret' },
    });
    expect(auth.current).toMatchObject({ user, token: 'abc' });
    expect(localStorage.getItem('token')).toBe('abc');
  });

  it('registers and logs in', async () => {
    const { requests } = mockApi({ 'POST /auth/register': session, 'GET /auth/me': ok(user) });
    const auth = await renderAuth();

    await act(() => auth.current.register('Ana', 'ana@example.com', 'secret'));

    expect(requests[0].body).toEqual({ name: 'Ana', email: 'ana@example.com', password: 'secret' });
    expect(auth.current.user).toEqual(user);
  });

  it.each([
    [refused('Credenciais inválidas'), 'Credenciais inválidas'],
    [{ status: 400, body: { message: ['Informe um e-mail válido'] } }, 'Informe um e-mail válido'],
    [{ status: 502 }, 'Erro interno do servidor. Tente novamente mais tarde.'],
    ['offline' as const, CONNECTION_ERROR],
  ])('explains a failed login: %j', async (reply, message) => {
    mockApi({ 'POST /auth/login': reply });
    const auth = await renderAuth();

    await expect(auth.current.login('a@b', 'x')).rejects.toThrow(message);

    expect(auth.current.user).toBeNull();
    expect(localStorage.getItem('token')).toBeNull();
  });
});
