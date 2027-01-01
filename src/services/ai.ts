const OLLAMA_URL = 'http://127.0.0.1:11434/api';
const TIMEOUT_MS = 120_000;

export class ModelError extends Error {
  constructor(message: string, readonly status = 502) {
    super(message);
  }
}

async function post(endpoint: 'chat' | 'embed', body: object, signal?: AbortSignal) {
  const timeout = AbortSignal.timeout(TIMEOUT_MS);
  try {
    const response = await fetch(`${OLLAMA_URL}/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });

    if (!response.ok) {
      if (response.status === 429) throw new ModelError('Ollama is busy. Try again shortly.', 429);
      if (response.status === 404) throw new ModelError('The requested model is not installed in Ollama.', 503);
      throw new ModelError('Ollama could not process this request.');
    }

    return await response.json();
  } catch (error) {
    if (signal?.aborted || error instanceof ModelError) throw error;
    if (timeout.aborted) throw new ModelError('Ollama took too long to respond. Try again.', 504);
    if (error instanceof SyntaxError) throw new ModelError('Invalid response from Ollama.');
    throw new ModelError('Cannot reach Ollama. Check that Ollama is running locally.', 503);
  }
}

export async function generateAnswer(
  prompt: string,
  system: string,
  { signal, json = false }: { signal: AbortSignal; json?: boolean },
): Promise<string> {
  const data = await post('chat', {
    model: 'llama3',
    messages: [{ role: 'system', content: system }, { role: 'user', content: prompt }],
    stream: false,
    format: json ? 'json' : undefined,
    options: { temperature: json ? 0 : 0.2 },
  }, signal);

  const answer = data?.message?.content;
  if (typeof answer !== 'string' || !answer.trim()) {
    throw new ModelError('Ollama returned an empty answer. Try again.');
  }
  return answer.trim();
}

export async function embedTexts(input: string[], signal?: AbortSignal): Promise<number[][]> {
  const data = await post('embed', { model: 'nomic-embed-text', input }, signal);
  const vectors: unknown = data?.embeddings;
  if (!Array.isArray(vectors) || vectors.length !== input.length ||
      !vectors.every(v => Array.isArray(v) && v.length > 0 && v.length === vectors[0].length &&
        v.every(Number.isFinite) && v.some(n => n !== 0))) {
    throw new ModelError('Invalid embeddings from Ollama.');
  }
  return vectors;
}
