import {
  ANTHROPIC_API_KEY,
  MODEL_NAME,
  MODEL_PROVIDER,
  OLLAMA_HOST,
  OPENAI_API_KEY,
  OPENAI_BASE_URL,
} from '../config';

export interface LlmStatus {
  configured: boolean;
  provider: 'openai' | 'anthropic' | 'ollama' | 'none';
  model: string;
  reason?: string;
}

function provider(): LlmStatus['provider'] {
  if (MODEL_PROVIDER === 'openai' || MODEL_PROVIDER === 'anthropic' || MODEL_PROVIDER === 'ollama') {
    return MODEL_PROVIDER;
  }
  if (ANTHROPIC_API_KEY) return 'anthropic';
  if (OPENAI_API_KEY) return 'openai';
  return 'none';
}

function modelFor(p: LlmStatus['provider']): string {
  if (MODEL_NAME) return MODEL_NAME;
  if (p === 'anthropic') return 'claude-sonnet-4-5';
  if (p === 'ollama') return 'qwen3:8b';
  if (p === 'openai') return 'gpt-4.1-mini';
  return '';
}

export function llmStatus(): LlmStatus {
  const p = provider();
  const model = modelFor(p);
  if (p === 'none') {
    return {
      configured: false,
      provider: 'none',
      model: '',
      reason: 'No model configured. Fold’s local router is handling the core jobs.',
    };
  }
  if (p === 'openai' && !OPENAI_API_KEY) {
    return { configured: false, provider: p, model, reason: 'OPENAI_API_KEY is missing.' };
  }
  if (p === 'anthropic' && !ANTHROPIC_API_KEY) {
    return { configured: false, provider: p, model, reason: 'ANTHROPIC_API_KEY is missing.' };
  }
  return { configured: true, provider: p, model };
}

interface CompleteOptions {
  system?: string;
  prompt: string;
  json?: boolean;
  maxTokens?: number;
  temperature?: number;
}

export async function complete(options: CompleteOptions): Promise<string> {
  const status = llmStatus();
  if (!status.configured) throw new Error(status.reason ?? 'No model configured');
  const maxTokens = options.maxTokens ?? 1600;
  const temperature = options.temperature ?? 0.5;

  if (status.provider === 'anthropic') {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: status.model,
        max_tokens: maxTokens,
        temperature,
        system: options.system,
        messages: [{ role: 'user', content: options.prompt }],
      }),
      signal: AbortSignal.timeout(90_000),
    });
    if (!response.ok) throw new Error(`Anthropic error ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const data = (await response.json()) as { content?: { type: string; text?: string }[] };
    return data.content?.map((part) => part.text ?? '').join('') ?? '';
  }

  if (status.provider === 'ollama') {
    const response = await fetch(`${OLLAMA_HOST.replace(/\/$/, '')}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: status.model,
        stream: false,
        format: options.json ? 'json' : undefined,
        options: { temperature },
        messages: [
          ...(options.system ? [{ role: 'system', content: options.system }] : []),
          { role: 'user', content: options.prompt },
        ],
      }),
      signal: AbortSignal.timeout(120_000),
    });
    if (!response.ok) throw new Error(`Ollama error ${response.status}: ${(await response.text()).slice(0, 300)}`);
    const data = (await response.json()) as { message?: { content?: string } };
    return data.message?.content ?? '';
  }

  const response = await fetch(`${OPENAI_BASE_URL.replace(/\/$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: status.model,
      temperature,
      max_tokens: maxTokens,
      ...(options.json ? { response_format: { type: 'json_object' } } : {}),
      messages: [
        ...(options.system ? [{ role: 'system', content: options.system }] : []),
        { role: 'user', content: options.prompt },
      ],
    }),
    signal: AbortSignal.timeout(90_000),
  });
  if (!response.ok) throw new Error(`Model error ${response.status}: ${(await response.text()).slice(0, 300)}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  return data.choices?.[0]?.message?.content ?? '';
}

export function extractJson<T>(raw: string): T {
  const cleaned = raw.replace(/```(?:json)?\s*/gi, '').replace(/```/g, '').trim();
  const firstObject = cleaned.indexOf('{');
  const firstArray = cleaned.indexOf('[');
  const start =
    firstArray === -1 ? firstObject : firstObject === -1 ? firstArray : Math.min(firstObject, firstArray);
  if (start === -1) throw new Error('No JSON found in model response');
  const opening = cleaned[start];
  const closing = opening === '[' ? ']' : '}';
  const end = cleaned.lastIndexOf(closing);
  if (end === -1) throw new Error('Unterminated JSON in model response');
  return JSON.parse(cleaned.slice(start, end + 1)) as T;
}

export async function completeJson<T>(options: CompleteOptions): Promise<T> {
  const raw = await complete({ ...options, json: true });
  return extractJson<T>(raw);
}
