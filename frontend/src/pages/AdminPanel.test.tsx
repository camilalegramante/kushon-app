import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiService } from '../services/api';
import { mockApi, ok, refused } from '../test/mockApi';
import { renderPage } from '../test/renderPage';
import { CONNECTION_ERROR } from '../utils/errors';
import AdminPanel from './AdminPanel';

const title = { id: '7', name: 'Akira', status: 'ONGOING', publisherId: 'p1' };

describe('AdminPanel', () => {
  let api: ReturnType<typeof mockApi>;

  beforeEach(() => {
    vi.stubGlobal('confirm', () => true);
    api = mockApi({
      'GET /publishers': ok([{ id: 'p1', name: 'Panini' }]),
      'GET /titles': ok([title]),
      'GET /titles/7/volumes': ok([]),
    });
  });

  const toast = async (text: string, type: string) => {
    const message = await screen.findByText(text);
    expect(message.parentElement?.className).toContain(`toast-${type}`);
  };

  it('explains why the data could not be loaded', async () => {
    api.replies['GET /titles'] = 'offline';
    renderPage(<AdminPanel />);
    await toast(CONNECTION_ERROR, 'error');
  });

  it('hides the details of unexpected loading errors', async () => {
    vi.spyOn(apiService, 'getTitles').mockRejectedValueOnce(new Error('x is undefined'));
    renderPage(<AdminPanel />);
    await toast('Erro ao carregar dados', 'error');
  });

  describe('adding a title', () => {
    async function submit() {
      const { container } = renderPage(<AdminPanel />);
      await waitFor(() => expect(api.requests.length).toBeGreaterThanOrEqual(3));
      await userEvent.type(screen.getByLabelText('Nome do Título *'), 'Slam Dunk');
      await userEvent.type(screen.getByLabelText('Autor *'), 'Inoue');
      await userEvent.type(screen.getByLabelText('Gênero *'), 'Esporte');
      await userEvent.type(screen.getByLabelText('Sinopse *'), 'Basquete');
      const file = new File(['x'], 'cover.png', { type: 'image/png' });
      for (const input of container.querySelectorAll<HTMLInputElement>('input[type=file]')) {
        await userEvent.upload(input, file);
      }
      await waitFor(() => expect(screen.getAllByAltText('Preview')).toHaveLength(2));
      await userEvent.click(container.querySelector('button[type=submit]')!);
    }

    it('confirms and shows the list', async () => {
      api.replies['POST /titles'] = ok(title);
      await submit();
      await toast('Título adicionado com sucesso!', 'success');
      expect(screen.getByText('Títulos Cadastrados (1)')).toBeTruthy();
    });

    it.each([
      [refused('Erro ao criar título: já existe um título'), 'Erro ao criar título: já existe um título'],
      [refused(), 'Erro ao adicionar título'],
      ['offline' as const, CONNECTION_ERROR],
      [{ status: 401, body: {} }, 'Sua sessão expirou. Entre novamente.'],
    ])('shows why it was refused and keeps the form: %j', async (reply, message) => {
      api.replies['POST /titles'] = reply;
      await submit();
      await toast(message, 'error');
      expect(screen.getByLabelText<HTMLInputElement>('Nome do Título *').value).toBe('Slam Dunk');
    });

    it('hides the details of unexpected errors', async () => {
      vi.spyOn(apiService, 'createTitle').mockRejectedValueOnce(new Error('x is undefined'));
      await submit();
      await toast('Erro ao adicionar título', 'error');
    });

    it('explains that a publisher is needed', async () => {
      api.replies['GET /publishers'] = ok([]);
      await submit();
      await toast('Nenhuma editora cadastrada. É preciso ter uma editora para adicionar títulos.', 'error');
      expect(api.requests.map((r) => r.route)).not.toContain('POST /titles');
    });
  });

  describe('deleting a title', () => {
    async function remove() {
      renderPage(<AdminPanel />);
      await userEvent.click(screen.getByRole('button', { name: 'Gerenciar Títulos' }));
      await userEvent.click(await screen.findByRole('button', { name: 'Excluir' }));
    }

    it('confirms', async () => {
      api.replies['DELETE /titles/7'] = ok();
      await remove();
      await toast('Título excluído com sucesso!', 'success');
    });

    it.each([
      [refused('Este título não pode ser excluído'), 'Este título não pode ser excluído'],
      [refused(), 'Erro ao excluir título'],
      ['offline' as const, CONNECTION_ERROR],
    ])('shows why it was refused: %j', async (reply, message) => {
      api.replies['DELETE /titles/7'] = reply;
      await remove();
      await toast(message, 'error');
      expect(screen.getByText('Akira')).toBeTruthy();
    });

    it('hides the details of unexpected errors', async () => {
      vi.spyOn(apiService, 'deleteTitle').mockRejectedValueOnce(new Error('x is undefined'));
      await remove();
      await toast('Erro ao excluir título', 'error');
    });
  });
});
