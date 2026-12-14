import type { Analysis, AnalysisType, AppSettings, Meeting } from '../shared/types';
import { PLATFORM_LABEL, clock, longDate } from '../shared/format';
import { defineMessages } from '../shared/i18n';

/** User-visible errors (shown in the UI). Instructions sent to the model stay in English. */
const t = defineMessages(
  {
    providerError: '{name} returned {status}: {detail}',
    noAnthropicKey: 'Add your Anthropic key in Settings → AI.',
    noGeminiKey: 'Add your Gemini key in Settings → AI.',
    noOpenaiKey: 'Add your OpenAI key in Settings → AI.',
    compatibleServer: 'Compatible server',
    nothingToAnalyze: 'This meeting has no utterances to analyze.',
  },
  {
    providerError: '{name} respondeu {status}: {detail}',
    noAnthropicKey: 'Informe a chave da Anthropic em Configurações → IA.',
    noGeminiKey: 'Informe a chave do Gemini em Configurações → IA.',
    noOpenaiKey: 'Informe a chave da OpenAI em Configurações → IA.',
    compatibleServer: 'Servidor compatível',
    nothingToAnalyze: 'A reunião não tem falas para analisar.',
  },
);

type Msg = { role: 'user' | 'assistant'; content: string };

const LANG: Record<string, string> = {
  'pt-BR': 'Always answer in Brazilian Portuguese.',
  'pt-PT': 'Always answer in European Portuguese (Portugal).',
  'en-US': 'Always answer in English.',
  'es-ES': 'Always answer in Spanish.',
  'fr-FR': 'Always answer in French.',
  'de-DE': 'Always answer in German.',
  'it-IT': 'Always answer in Italian.',
  auto: 'Answer in the main language spoken in the transcript.',
};

export function languageLine(code: string): string {
  return LANG[code] ?? LANG.auto;
}

export function transcriptForLLM(m: Meeting): string {
  if (!m.transcript.length) return '(no utterances recorded)';
  return m.transcript
    .map((u) => {
      const tag = u.tags?.length ? ` [tagged: ${u.tags.join(', ')}]` : '';
      return `[${clock(u.timestamp)}] ${u.speaker}: ${u.text}${tag}`;
    })
    .join('\n');
}

function header(m: Meeting): string {
  return `Meeting: ${m.title}\nPlatform: ${PLATFORM_LABEL[m.platform] ?? m.platform}\nDate: ${longDate(m.startedAt)}`;
}

async function call(settings: AppSettings, system: string, messages: Msg[], json = false): Promise<string> {
  const p = settings.activeProvider;
  const signal = AbortSignal.timeout(120_000);
  const fail = async (r: Response, name: string) => {
    let detail = '';
    try {
      const body = await r.json();
      detail = body?.error?.message ?? body?.error ?? JSON.stringify(body);
    } catch {
      detail = r.statusText;
    }
    throw new Error(t('providerError', { name, status: r.status, detail: String(detail).slice(0, 300) }));
  };

  if (p === 'anthropic') {
    const { apiKey, model } = settings.providers.anthropic;
    if (!apiKey) throw new Error(t('noAnthropicKey'));
    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      signal,
      headers: {
        'content-type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({ model, max_tokens: 4096, system, messages }),
    });
    if (!r.ok) await fail(r, 'Anthropic');
    const d = await r.json();
    return (d.content ?? []).map((c: { text?: string }) => c.text ?? '').join('');
  }

  if (p === 'gemini') {
    const { apiKey, model } = settings.providers.gemini;
    if (!apiKey) throw new Error(t('noGeminiKey'));
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: messages.map((m) => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] })),
          generationConfig: { temperature: 0.3, ...(json ? { responseMimeType: 'application/json' } : {}) },
        }),
      },
    );
    if (!r.ok) await fail(r, 'Gemini');
    const d = await r.json();
    return (d.candidates?.[0]?.content?.parts ?? []).map((x: { text?: string }) => x.text ?? '').join('');
  }

  if (p === 'ollama') {
    const { baseUrl, model } = settings.providers.ollama;
    const r = await fetch(`${baseUrl.replace(/\/+$/, '')}/api/chat`, {
      method: 'POST',
      signal,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        stream: false,
        ...(json ? { format: 'json' } : {}),
        messages: [{ role: 'system', content: system }, ...messages],
      }),
    });
    if (!r.ok) await fail(r, 'Ollama');
    const d = await r.json();
    return d.message?.content ?? '';
  }

  // openai + openai-compatible
  const cfg = settings.providers[p];
  if (p === 'openai' && !cfg.apiKey) throw new Error(t('noOpenaiKey'));
  const base = (cfg.baseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (cfg.apiKey) headers.authorization = `Bearer ${cfg.apiKey}`;
  const r = await fetch(`${base}/chat/completions`, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.3,
      ...(json && p === 'openai' ? { response_format: { type: 'json_object' } } : {}),
      messages: [{ role: 'system', content: system }, ...messages],
    }),
  });
  if (!r.ok) await fail(r, p === 'openai' ? 'OpenAI' : t('compatibleServer'));
  const d = await r.json();
  return d.choices?.[0]?.message?.content ?? '';
}

function toLines(v: unknown): string[] {
  if (Array.isArray(v)) return v.map((x) => String(typeof x === 'object' ? Object.values(x as object).join(' — ') : x).trim()).filter(Boolean);
  if (typeof v === 'string')
    return v
      .split('\n')
      .map((l) => l.trim().replace(/^[-*•\d.)\s]+/, ''))
      .filter(Boolean);
  return [];
}

/** Extracts the first JSON object from a model reply (tolerates ``` fences and prose around it). */
export function parseAnalysisJson(text: string): Analysis | null {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    const o = JSON.parse(text.slice(start, end + 1));
    return {
      summary: typeof o.summary === 'string' ? o.summary.trim() : undefined,
      decisions: toLines(o.decisions),
      actionItems: toLines(o.actionItems ?? o.action_items ?? o.actions),
    };
  } catch {
    return null;
  }
}

/** One request for everything (cheaper and faster than v1's three sequential calls). */
export async function analyze(settings: AppSettings, m: Meeting, type: AnalysisType): Promise<Analysis> {
  if (!m.transcript.length) throw new Error(t('nothingToAnalyze'));
  const pr = settings.prompts;
  const lang = languageLine(settings.aiLanguage);
  const transcript = transcriptForLLM(m);

  if (type !== 'all') {
    const instr = type === 'executive' ? pr.executive : type === 'actionItems' ? pr.actionItems : pr.decisions;
    const text = await call(settings, `You analyze meeting transcripts. ${lang}`, [
      { role: 'user', content: `${instr}\n\n${header(m)}\n\n<transcript>\n${transcript}\n</transcript>` },
    ]);
    if (type === 'executive') return { summary: text.trim() };
    return type === 'actionItems' ? { actionItems: toLines(text) } : { decisions: toLines(text) };
  }

  const system = `You analyze meeting transcripts and reply with valid JSON only. ${lang}`;
  const user = `Analyze the meeting below and return a JSON object with exactly these keys:
- "summary": text (markdown allowed) following these instructions:
${pr.executive}
- "decisions": list of strings following these instructions:
${pr.decisions}
- "actionItems": list of strings following these instructions:
${pr.actionItems}

Utterances marked [tagged: action-item] or [tagged: decision] were highlighted by the participants; give them priority.
If there are no decisions or action items, use empty lists.

${header(m)}

<transcript>
${transcript}
</transcript>`;

  const text = await call(settings, system, [{ role: 'user', content: user }], true);
  return parseAnalysisJson(text) ?? { summary: text.trim(), decisions: [], actionItems: [] };
}

export async function chat(settings: AppSettings, m: Meeting, question: string, history: Msg[]): Promise<string> {
  const system = `${settings.prompts.customChatPrompt}\n${languageLine(settings.aiLanguage)}\n\n${header(m)}\n\n<transcript>\n${transcriptForLLM(m)}\n</transcript>`;
  const msgs: Msg[] = [...history.slice(-10), { role: 'user', content: question }];
  return (await call(settings, system, msgs)).trim();
}

export async function ping(settings: AppSettings): Promise<string> {
  return (await call(settings, 'Answer in at most 5 words.', [{ role: 'user', content: 'Say "connection ok".' }])).trim();
}
