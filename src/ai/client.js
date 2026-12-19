const LOCAL_ENDPOINTS = ['http://localhost:11434', 'http://127.0.0.1:11434'];
const REQUEST_TIMEOUT_MS = 1800;

function timeoutSignal(timeoutMs) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  return { signal: controller.signal, clear: () => window.clearTimeout(timer) };
}

function normalizeEndpoint(value) {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;
    return url.origin.replace(/\/+$/, '');
  } catch {
    return null;
  }
}

async function probeEndpoint(endpoint) {
  const timeout = timeoutSignal(REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${endpoint}/api/tags`, { signal: timeout.signal });
    if (!response.ok) return null;
    const payload = await response.json();
    return Array.isArray(payload.models) ? payload.models : null;
  } catch (error) {
    if (!(error instanceof TypeError)) return null;
    const corsTimeout = timeoutSignal(REQUEST_TIMEOUT_MS);
    try {
      const opaque = await fetch(`${endpoint}/api/tags`, { mode: 'no-cors', signal: corsTimeout.signal });
      return opaque.type === 'opaque' ? { corsBlocked: true } : null;
    } catch {
      return null;
    } finally {
      corsTimeout.clear();
    }
  } finally {
    timeout.clear();
  }
}

async function* streamChat(endpoint, request) {
  const response = await fetch(`${endpoint}/api/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...request, stream: true }),
    signal: request.signal,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Ollama returned ${response.status}${detail ? `: ${detail.slice(0, 240)}` : ''}`);
  }
  if (!response.body) throw new Error('Ollama did not provide a streaming response.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  while (true) {
    const { value, done } = await reader.read();
    pending += decoder.decode(value || new Uint8Array(), { stream: !done });
    const lines = pending.split(/\r?\n/);
    pending = lines.pop() || '';
    for (const line of lines) {
      if (!line.trim()) continue;
      let chunk;
      try {
        chunk = JSON.parse(line);
      } catch {
        throw new Error('Ollama returned an unreadable streaming response.');
      }
      if (chunk.error) throw new Error(chunk.error);
      if (chunk.message?.content) yield chunk.message.content;
      if (chunk.done) return;
    }
    if (done) break;
  }
  if (pending.trim()) {
    let chunk;
    try {
      chunk = JSON.parse(pending);
    } catch {
      throw new Error('Ollama returned an unreadable streaming response.');
    }
    if (chunk.error) throw new Error(chunk.error);
    if (chunk.message?.content) yield chunk.message.content;
  }
}

export function createAiClient(G) {
  let endpoint = null;
  let corsBlocked = false;
  let availableModels = [];

  function updateStatus(status) {
    G.state.ai = { ...G.state.ai, ...status };
    G.bus.emit('ai:status', G.state.ai);
  }

  async function discover() {
    const preferred = normalizeEndpoint(G.state.settings.ollamaUrl);
    const candidates = [...new Set([preferred, ...LOCAL_ENDPOINTS].filter(Boolean))];
    endpoint = null;
    corsBlocked = false;
    availableModels = [];
    for (const candidate of candidates) {
      const result = await probeEndpoint(candidate);
      if (Array.isArray(result)) {
        endpoint = candidate;
        availableModels = result;
        corsBlocked = false;
        break;
      }
      if (result?.corsBlocked) {
        endpoint = candidate;
        corsBlocked = true;
        break;
      }
    }
    updateStatus({
      available: Boolean(endpoint && !corsBlocked),
      blockedByCors: corsBlocked,
      endpoint,
      models: availableModels,
    });
    return availableModels;
  }

  return {
    discover,
    async listModels() {
      if (!endpoint || corsBlocked) await discover();
      if (!endpoint || corsBlocked) return [];
      const timeout = timeoutSignal(REQUEST_TIMEOUT_MS);
      try {
        const response = await fetch(`${endpoint}/api/tags`, { signal: timeout.signal });
        if (!response.ok) throw new Error(`Could not list Ollama models (${response.status}).`);
        const payload = await response.json();
        availableModels = Array.isArray(payload.models) ? payload.models : [];
        updateStatus({ available: true, blockedByCors: false, models: availableModels });
        return availableModels;
      } finally {
        timeout.clear();
      }
    },
    chat({ system, messages, model, signal }) {
      if (!endpoint || corsBlocked) return null;
      return streamChat(endpoint, {
        model: model || G.state.settings.model,
        messages: [{ role: 'system', content: system }, ...messages],
        signal,
      });
    },
    async complete({ prefix, suffix = '', model, signal }) {
      if (!endpoint || corsBlocked) return null;
      const response = await fetch(`${endpoint}/api/generate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: model || G.state.settings.model,
          prompt: prefix,
          suffix,
          stream: false,
          options: { num_predict: 64, temperature: 0.15 },
        }),
        signal,
      });
      if (!response.ok) throw new Error(`Ollama completion failed (${response.status}).`);
      const result = await response.json();
      return typeof result.response === 'string' ? result.response : '';
    },
    getEndpoint() { return endpoint; },
  };
}
