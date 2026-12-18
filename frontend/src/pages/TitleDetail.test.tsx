import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiService } from '../services/api';
import { mockApi, ok, refused } from '../test/mockApi';
import { renderPage } from '../test/renderPage';
import { CONNECTION_ERROR } from '../utils/errors';
import TitleDetail from './TitleDetail';

describe('TitleDetail', () => {
  let api: ReturnType<typeof mockApi>;

  beforeEach(() => {
    api = mockApi({
      'GET /titles/7': ok({ id: '7', name: 'Akira' }),
      'GET /titles/7/volumes': ok([{ id: 'v1', number: 1 }, { id: 'v2', number: 2 }]),
      'GET /user/titles/7/volumes': ok([{ volumeId: 'v1', owned: true }]),
      'GET /user/titles/7/notifications': ok({ emailOnNewVolume: false }),
    });
  });

  const open = async () => {
    renderPage(<TitleDetail />, { path: '/title/:titleId', url: '/title/7' });
    await waitFor(() => expect(screen.queryByText('Carregando título...')).toBeNull());
  };

  it('explains why the title could not be loaded', async () => {
    api.replies['GET /titles/7'] = 'offline';
    await open();
    expect(screen.getByText(CONNECTION_ERROR)).toBeTruthy();
  });

  it('hides the details of unexpected loading errors', async () => {
    vi.spyOn(apiService, 'getTitle').mockRejectedValueOnce(new Error('x is undefined'));
    await open();
    expect(screen.getByText('Erro ao carregar título')).toBeTruthy();
  });

  describe('saving progress', () => {
    const save = async () => {
      await open();
      await userEvent.click(screen.getByText('Salvar Progresso'));
    };

    it('saves the toggled volumes', async () => {
      api.replies['PUT /user/titles/7/volumes'] = ok();
      await open();
      expect(screen.getAllByText('Adicionado')).toHaveLength(1);
      await userEvent.click(screen.getByText('Vol. 2'));
      expect(screen.getAllByText('Adicionado')).toHaveLength(2);
      await userEvent.click(screen.getByText('Vol. 1'));
      await userEvent.click(screen.getByText('Salvar Progresso'));

      expect(await screen.findByText('Progresso salvo com sucesso!')).toBeTruthy();
      expect(api.requests.at(-1)?.body).toEqual({
        volumes: [{ volumeId: 'v1', owned: false }, { volumeId: 'v2', owned: true }],
      });
    });

    it.each([
      [refused('Título não encontrado'), 'Título não encontrado'],
      [refused(), 'Erro ao salvar progresso'],
      ['offline' as const, CONNECTION_ERROR],
    ])('shows why it was refused: %j', async (reply, message) => {
      api.replies['PUT /user/titles/7/volumes'] = reply;
      await save();
      expect(await screen.findByText(message)).toBeTruthy();
    });

    it('hides the details of unexpected errors', async () => {
      vi.spyOn(apiService, 'updateUserVolumeProgress').mockRejectedValueOnce(new Error('x is undefined'));
      await save();
      expect(await screen.findByText('Erro ao salvar progresso')).toBeTruthy();
    });
  });

  describe('turning notifications on', () => {
    const toggle = async () => {
      await open();
      await userEvent.click(screen.getByRole('checkbox'));
    };

    it.each([
      [refused('Recusado'), 'Recusado'],
      [refused(), 'Erro ao atualizar notificação'],
      ['offline' as const, CONNECTION_ERROR],
    ])('shows why it was refused and turns it back off: %j', async (reply, message) => {
      api.replies['PUT /user/titles/7/notifications'] = reply;
      await toggle();
      expect(await screen.findByText(message)).toBeTruthy();
      expect(screen.getByRole<HTMLInputElement>('checkbox').checked).toBe(false);
    });

    it('hides the details of unexpected errors', async () => {
      vi.spyOn(apiService, 'updateNotificationPreference').mockRejectedValueOnce(new Error('x is undefined'));
      await toggle();
      expect(await screen.findByText('Erro ao atualizar notificação')).toBeTruthy();
    });
  });
});
