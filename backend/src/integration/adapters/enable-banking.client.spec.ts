import { generateKeyPairSync } from 'crypto';
import { EnableBankingHttpClient } from './enable-banking.client';

describe('EnableBankingHttpClient', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

  it('follows the transactions continuation key and stops on a missing next page', async () => {
    const urls: string[] = [];
    const fetchImpl = jest.fn(async (url: string, _init?: RequestInit) => {
      urls.push(String(url));
      const page = String(url).includes('continuation_key') ? { transactions: [{ entry_reference: 'b' }] } : {
        transactions: [{ entry_reference: 'a' }],
        continuation_key: 'next',
      };
      return new Response(JSON.stringify(page), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
    const client = new EnableBankingHttpClient({ applicationId: 'app-1', privateKey: pem }, fetchImpl as unknown as typeof fetch);

    await expect(client.getTransactions('acc-1', { dateFrom: '2026-01-01', dateTo: '2026-03-01' })).resolves.toEqual([
      { entry_reference: 'a' },
      { entry_reference: 'b' },
    ]);
    expect(urls[0]).toContain('/accounts/acc-1/transactions?');
    expect(urls[0]).toContain('transaction_status=BOOK');
    expect(urls[1]).toContain('continuation_key=next');
    const headers = fetchImpl.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers.Authorization).toMatch(/^Bearer /);
  });

  it('treats a missing session as already closed', async () => {
    const fetchImpl = jest.fn(async () => new Response('missing', { status: 404 }));
    const client = new EnableBankingHttpClient({ applicationId: 'app-1', privateKey: pem }, fetchImpl as unknown as typeof fetch);

    await expect(client.deleteSession('session-1')).resolves.toBeUndefined();
  });

  it('surfaces the API status when a call fails', async () => {
    const fetchImpl = jest.fn(async () => new Response('nope', { status: 401 }));
    const client = new EnableBankingHttpClient({ applicationId: 'app-1', privateKey: pem }, fetchImpl as unknown as typeof fetch);

    await expect(client.getSession('session-1')).rejects.toThrow('401');
  });
});
