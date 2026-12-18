import { describe, expect, it } from 'vitest';
import { ApiError, getErrorMessage, responseMessage } from './errors';

describe('responseMessage', () => {
  it.each([
    [401, { message: 'Unauthorized' }, 'Sua sessão expirou. Entre novamente.'],
    [413, { message: 'File too large' }, 'Imagem muito grande. Cada arquivo pode ter até 5 MB.'],
    [500, { message: 'Internal server error' }, 'Erro interno do servidor. Tente novamente mais tarde.'],
    [503, null, 'Erro interno do servidor. Tente novamente mais tarde.'],
    [403, { message: 'Acesso restrito a administradores' }, 'Acesso restrito a administradores'],
    [499, { message: 'Motivo' }, 'Motivo'],
    [400, { message: ['Informe o nome', 'Informe a editora'] }, 'Informe o nome. Informe a editora'],
    [400, { message: [] }, 'Não foi possível concluir a operação.'],
    [400, {}, 'Não foi possível concluir a operação.'],
    [404, null, 'Não foi possível concluir a operação.'],
  ])('%i %j -> %s', (status, body, expected) => {
    expect(responseMessage(status, body)).toBe(expected);
  });
});

describe('getErrorMessage', () => {
  it('shows only messages written for the user', () => {
    expect(getErrorMessage(new ApiError('Título não encontrado'), 'Erro')).toBe('Título não encontrado');
    expect(getErrorMessage(new TypeError('x is undefined'), 'Erro')).toBe('Erro');
    expect(getErrorMessage('text', 'Erro')).toBe('Erro');
  });
});
