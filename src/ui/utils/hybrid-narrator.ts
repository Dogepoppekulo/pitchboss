import { InboxMessage } from '../../core-domain/types';

export interface HybridNarratorConfig {
  enabled: boolean;
  endpoint: string;
  model: string;
}

const NARRATOR_KEY = 'pb27_hybrid_narrator_v1';

const DEFAULT_CONFIG: HybridNarratorConfig = {
  enabled: false,
  endpoint: 'http://localhost:11434/api/generate',
  model: 'llama3.2',
};

export function getNarratorConfig(): HybridNarratorConfig {
  if (typeof window === 'undefined') return DEFAULT_CONFIG;
  try {
    const raw = window.localStorage.getItem(NARRATOR_KEY);
    if (!raw) return DEFAULT_CONFIG;
    const parsed = JSON.parse(raw) as Partial<HybridNarratorConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      endpoint: typeof parsed.endpoint === 'string' && parsed.endpoint ? parsed.endpoint : DEFAULT_CONFIG.endpoint,
      model: typeof parsed.model === 'string' && parsed.model ? parsed.model : DEFAULT_CONFIG.model,
    };
  } catch {
    return DEFAULT_CONFIG;
  }
}

export function saveNarratorConfig(config: HybridNarratorConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(NARRATOR_KEY, JSON.stringify(config));
  } catch {
    // Ignore storage errors
  }
}

/**
 * Optional local Ollama / compatible LLM narrative enhancer for Inbox headlines.
 * Always falls back cleanly to the deterministic message body if disabled or unreachable.
 */
export async function enhanceInboxMessageWithLlm(
  message: InboxMessage,
  clubName: string,
  managerName: string
): Promise<{ text: string; usedLlm: boolean }> {
  const cfg = getNarratorConfig();
  if (!cfg.enabled || typeof fetch === 'undefined') {
    return { text: message.body, usedLlm: false };
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 5500);
  try {
    const prompt = [
      `You are the press officer of a football career management game (${clubName}, manager ${managerName}).`,
      `Rewrite this news item in concise sports journalism English (max 2 sentences, without inventing scores or external facts):`,
      `Title: ${message.title}`,
      `Body: ${message.body}`,
    ].join('\n');

    const res = await fetch(cfg.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        model: cfg.model,
        prompt,
        stream: false,
      }),
    });
    if (!res.ok) {
      return { text: message.body, usedLlm: false };
    }
    const data = (await res.json()) as { response?: string };
    const rewritten = data.response?.trim();
    if (!rewritten) {
      return { text: message.body, usedLlm: false };
    }
    return { text: rewritten, usedLlm: true };
  } catch {
    return { text: message.body, usedLlm: false };
  } finally {
    window.clearTimeout(timeout);
  }
}
