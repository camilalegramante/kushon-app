import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiService } from '../services/api';
import { mockApi, ok, refused } from '../test/mockApi';
import { renderPage } from '../test/renderPage';
import { CONNECTION_ERROR } from '../utils/errors';
import EditTitle from './EditTitle';

describe('EditTitle', () => {
  let api: ReturnType<typeof mockApi>;

  beforeEach(() => {
    api = mockApi({
      'GET /publishers': ok([{ id: 'p1', name: 'Panini' }]),
      'GET /titles/7': ok({ id: '7', name: 'Akira', author: 'Otomo', genre: 'Sci-fi', synopsis: 'Moto', status: 'ONGOING' }),
      'GET /titles/7/volumes': ok([{ id: 'v1', number: 1 }]),
    });
  });

  const open = () => renderPage(<EditTitle />, { path: '/admin/edit/:titleId', url: '/admin/edit/7' });

  it.each([
    [refused('Title missing'), 'Título não encontrado'],
    ['offline' as const, CONNECTION_ERROR],
  ])('explains why the title could not be loaded: %j', async (reply, message) => {
    api.replies['GET /titles/7'] = reply;
    open();
    expect(await screen.findByText(message)).toBeTruthy();
  });

  it('hides the details of unexpected loading errors', async () => {
    vi.spyOn(apiService, 'getTitle').mockRejectedValueOnce(new Error('x is undefined'));
    open();
    expect(await screen.findByText('Erro ao carregar dados')).toBeTruthy();
  });

  describe.each([
    ['without images', false],
    ['with images', true],
  ])('saving %s', (_, withImage) => {
    async function save() {
      const { container } = open();
      await screen.findByText('Editar Título: Akira');
      if (withImage) {
        const input = container.querySelector<HTMLInputElement>('input[type=file]')!;
        await userEvent.upload(input, new File(['x'], 'cover.png', { type: 'image/png' }));
        await screen.findByAltText('Preview');
      }
      await userEvent.click(screen.getByRole('button', { name: 'Salvar Alterações' }));
    }

    it('confirms and returns to the panel', async () => {
      api.replies['PUT /titles/7'] = ok();
      await save();
      expect(await screen.findByText('Título atualizado com sucesso!')).toBeTruthy();
      expect(screen.getByText('at /admin')).toBeTruthy();
      expect(api.requests.at(-1)?.body instanceof FormData).toBe(withImage);
    });

    it.each([
      [refused('Erro ao atualizar título: editora não encontrada'), 'Erro ao atualizar título: editora não encontrada'],
      [refused(), 'Erro ao atualizar título'],
      [{ status: 413 }, 'Imagem muito grande. Cada arquivo pode ter até 5 MB.'],
    ])('shows why it was refused, on the page and as a toast: %j', async (reply, message) => {
      api.replies['PUT /titles/7'] = reply;
      await save();
      await waitFor(() => expect(screen.getAllByText(message)).toHaveLength(2));
    });

    it('hides the details of unexpected errors', async () => {
      const method = withImage ? 'updateTitleWithImages' : 'updateTitle';
      vi.spyOn(apiService, method).mockRejectedValueOnce(new Error('x is undefined'));
      await save();
      await waitFor(() => expect(screen.getAllByText('Erro ao atualizar título')).toHaveLength(2));
    });
  });
});
