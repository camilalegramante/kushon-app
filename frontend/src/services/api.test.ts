import { describe, expect, it, vi } from 'vitest';
import { mockApi, ok, refused } from '../test/mockApi';
import { ApiError, CONNECTION_ERROR } from '../utils/errors';
import { logger } from '../utils/logger';
import { apiService } from './api';

describe('apiService', () => {
  it('sends JSON with the token and returns the reply', async () => {
    localStorage.setItem('token', 'abc');
    const { requests } = mockApi({ 'POST /publishers': ok({ id: '1' }) });
    const request = vi.spyOn(logger, 'apiRequest');
    const response = vi.spyOn(logger, 'apiResponse');

    const reply = await apiService.createPublisher({ name: 'Panini' });

    expect(reply).toEqual({ success: true, data: { id: '1' } });
    expect(requests).toEqual([
      {
        route: 'POST /publishers',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer abc' },
        body: { name: 'Panini' },
      },
    ]);
    const url = expect.stringMatching(/\/api\/publishers$/);
    expect(request).toHaveBeenCalledWith('POST', url, { name: 'Panini' });
    expect(response).toHaveBeenCalledWith('POST', url, 200, expect.any(Number), reply);
    expect(response.mock.calls[0][3]).toBeLessThan(5000);
  });

  it('sends GET without a token when logged out', async () => {
    const { requests } = mockApi({ 'GET /titles': ok([]) });
    await apiService.getTitles();
    expect(requests).toEqual([
      { route: 'GET /titles', headers: { 'Content-Type': 'application/json' }, body: undefined },
    ]);
  });

  it('lets the browser set the Content-Type of forms', async () => {
    const { requests } = mockApi({ 'POST /titles': ok(), 'PUT /titles/7': ok() });
    const form = new FormData();

    await apiService.createTitle(form);
    await apiService.updateTitleWithImages('7', form);

    expect(requests).toEqual([
      { route: 'POST /titles', headers: {}, body: form },
      { route: 'PUT /titles/7', headers: {}, body: form },
    ]);
  });

  it.each([
    ['offline' as const, CONNECTION_ERROR],
    [{ status: 403, body: { message: 'Acesso restrito a administradores' } }, 'Acesso restrito a administradores'],
    [{ status: 400 }, 'Não foi possível concluir a operação.'],
  ])('explains and logs a failure: %j', async (reply, message) => {
    mockApi({ 'DELETE /titles/7': reply });
    const log = vi.spyOn(logger, 'apiError');

    const error = await apiService.deleteTitle('7').catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).message).toBe(message);
    expect(log).toHaveBeenCalledWith('DELETE', expect.stringMatching(/\/titles\/7$/), error);
  });

  it('returns refusals that came with a 2xx status', async () => {
    mockApi({ 'DELETE /titles/7': refused('Título não encontrado') });
    expect(await apiService.deleteTitle('7')).toEqual({ success: false, message: 'Título não encontrado' });
  });
});
