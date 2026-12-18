import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { apiService } from '../services/api';
import { mockApi } from '../test/mockApi';
import { renderPage } from '../test/renderPage';
import { CONNECTION_ERROR } from '../utils/errors';
import AllTitles from './AllTitles';
import MyTitles from './MyTitles';
import UserPanel from './UserPanel';

describe.each([
  ['AllTitles', <AllTitles />],
  ['MyTitles', <MyTitles />],
  ['UserPanel', <UserPanel />],
])('%s', (_, page) => {
  it('explains why the titles could not be loaded', async () => {
    mockApi({ 'GET /titles': 'offline' });
    renderPage(page);
    const toast = await screen.findByText(CONNECTION_ERROR);
    expect(toast.parentElement?.className).toContain('toast-error');
  });

  it('hides the details of unexpected errors', async () => {
    vi.spyOn(apiService, 'getTitles').mockRejectedValueOnce(new Error('x is undefined'));
    renderPage(page);
    expect(await screen.findByText('Erro ao carregar títulos')).toBeTruthy();
  });
});
