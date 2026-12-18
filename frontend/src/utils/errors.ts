/** An error whose message was written for the user and can be shown as is. */
export class ApiError extends Error {}

export const CONNECTION_ERROR =
  'Não foi possível conectar ao servidor. Verifique sua conexão e tente novamente.';

/** Explains a response that was refused, from its status and JSON body (if any). */
export function responseMessage(status: number, body: unknown): string {
  if (status === 401) return 'Sua sessão expirou. Entre novamente.';
  if (status === 413) return 'Imagem muito grande. Cada arquivo pode ter até 5 MB.';
  if (status >= 500) return 'Erro interno do servidor. Tente novamente mais tarde.';

  const message = (body as { message?: string | string[] } | null)?.message;
  const text = Array.isArray(message) ? message.join('. ') : message;
  return text || 'Não foi possível concluir a operação.';
}

/** The message to show for a caught error; unexpected errors get the fallback. */
export function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}
