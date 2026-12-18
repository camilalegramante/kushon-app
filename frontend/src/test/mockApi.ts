import { vi } from 'vitest';

type Reply = { status?: number; body?: unknown } | 'offline';

/**
 * Replaces fetch with fixed replies, keyed by "METHOD /path" (without /api). Change or add
 * replies at any time through the returned `replies`; `requests` lists what was sent.
 */
export function mockApi(replies: Record<string, Reply>) {
  const requests: { route: string; headers: Record<string, string>; body: unknown }[] = [];

  vi.stubGlobal('fetch', async (url: string, options: RequestInit = {}) => {
    const route = `${options.method ?? 'GET'} ${url.split('/api')[1]}`;
    requests.push({
      route,
      headers: (options.headers ?? {}) as Record<string, string>,
      body: typeof options.body === 'string' ? JSON.parse(options.body) : options.body,
    });

    const reply = replies[route];
    if (!reply) throw new Error(`No mocked reply for ${route}`);
    if (reply === 'offline') throw new TypeError('Failed to fetch');
    // Without a body the reply is not JSON, as when a proxy answers.
    const text = reply.body === undefined ? '<html>' : JSON.stringify(reply.body);
    return new Response(text, { status: reply.status ?? 200 });
  });

  return { replies, requests };
}

export const ok = (data?: unknown) => ({ body: { success: true, data } });
export const refused = (message?: string) => ({ body: { success: false, message } });
