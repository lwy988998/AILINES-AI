import type { RawSearchResult } from '@/lib/search/searchProvider';

const DEFAULT_BOCHA_BASE_URL = 'https://api.bochaai.com';
const BOCHA_TIMEOUT_MS = 15_000;

type BochaWebPage = {
  name?: unknown;
  title?: unknown;
  url?: unknown;
  snippet?: unknown;
  summary?: unknown;
  content?: unknown;
  siteName?: unknown;
  site?: unknown;
};

type BochaSearchResponse = {
  data?: {
    webPages?: {
      value?: BochaWebPage[];
    };
    results?: BochaWebPage[];
  };
  results?: BochaWebPage[];
};

export class BochaSearchError extends Error {
  constructor(message = 'Bocha search failed') {
    super(message);
    this.name = 'BochaSearchError';
  }
}

/** 额度/配额类错误：主 key 触发时自动切换到备用 key 重试 */
export class BochaQuotaError extends BochaSearchError {
  constructor(message = 'Bocha quota exhausted') {
    super(message);
    this.name = 'BochaQuotaError';
  }
}

function getBochaApiKeys(): string[] {
  const keys = [
    process.env.BOCHA_API_KEY,
    process.env.BOCHA_API_KEY_BACKUP,
    process.env.BOCHA_API_KEY_SECONDARY,
  ];
  return [...new Set(keys.map((key) => key?.trim()).filter((key): key is string => Boolean(key)))];
}

function isQuotaExhausted(status: number, body: string): boolean {
  if (status === 401 || status === 402 || status === 403 || status === 429) return true;
  if (status >= 400) {
    const lower = body.toLowerCase();
    return /(balance|quota|insufficient|额度|余额|exceeded|limit)/.test(lower);
  }
  return false;
}

function getBochaEndpoint() {
  const baseUrl = process.env.BOCHA_BASE_URL?.trim().replace(/\/$/, '') || DEFAULT_BOCHA_BASE_URL;
  return `${baseUrl}/v1/web-search`;
}

function toStringValue(value: unknown) {
  return typeof value === 'string' ? value.trim() : '';
}

function extractBochaResults(data: BochaSearchResponse): BochaWebPage[] {
  if (Array.isArray(data.data?.webPages?.value)) return data.data.webPages.value;
  if (Array.isArray(data.data?.results)) return data.data.results;
  if (Array.isArray(data.results)) return data.results;
  return [];
}

function normalizeBochaResult(result: BochaWebPage): RawSearchResult | null {
  const title = toStringValue(result.name) || toStringValue(result.title);
  const url = toStringValue(result.url);

  if (!title || !url) return null;

  return {
    title,
    url,
    content: toStringValue(result.summary) || toStringValue(result.snippet) || toStringValue(result.content),
    source: toStringValue(result.siteName) || toStringValue(result.site),
  };
}

async function requestBocha(query: string, apiKey: string): Promise<RawSearchResult[]> {
  const response = await fetch(getBochaEndpoint(), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    signal: AbortSignal.timeout(BOCHA_TIMEOUT_MS),
    body: JSON.stringify({
      query,
      count: 5,
      summary: true,
      freshness: 'noLimit',
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => '');
    if (isQuotaExhausted(response.status, errorBody)) {
      throw new BochaQuotaError(`Bocha quota exhausted (HTTP ${response.status})`);
    }
    throw new BochaSearchError(`Bocha request failed (HTTP ${response.status})`);
  }

  const data = (await response.json()) as BochaSearchResponse;
  return extractBochaResults(data)
    .map(normalizeBochaResult)
    .filter((result): result is RawSearchResult => Boolean(result));
}

export async function searchBocha(query: string): Promise<RawSearchResult[]> {
  const apiKeys = getBochaApiKeys();

  if (!apiKeys.length) {
    throw new BochaSearchError('Bocha key missing');
  }

  let lastError: BochaSearchError | null = null;

  for (const apiKey of apiKeys) {
    try {
      return await requestBocha(query, apiKey);
    } catch (error) {
      if (error instanceof BochaQuotaError) {
        // 额度不足：记录并尝试下一个 key
        lastError = error;
        continue;
      }
      // 其他错误（超时、网络、非额度类 HTTP 错误）直接抛出，不做 key 轮换
      throw error;
    }
  }

  throw lastError ?? new BochaSearchError('Bocha request failed');
}
