// The only file that talks to a model. Everything else calls ask().
import OpenAI from 'openai';

let client;
const TIMEOUT = 25_000;

function parse(text) {
  const t = text.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '');
  return JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
}

// Sends a prompt, expects JSON, checks it with `validate` (return a problem
// string, or nothing if fine) and retries once, within one shared time limit.
export async function ask(prompt, validate = () => {}, { model = process.env.LLM_MODEL, timeout = TIMEOUT } = {}) {
  if (!model || !process.env.OPENAI_API_KEY) throw new Error('model not configured');
  client ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, baseURL: process.env.LLM_BASE_URL || undefined, maxRetries: 0 });
  const signal = AbortSignal.timeout(timeout);
  const messages = [{ role: 'user', content: prompt }];
  for (let attempt = 0; ; attempt++) {
    let text = '', problem;
    try {
      const r = await client.chat.completions.create({ model, messages }, { signal });
      text = r.choices[0].message.content ?? '';
      const data = parse(text);
      problem = validate(data);
      if (!problem) return data;
    } catch (e) {
      if (signal.aborted) throw new Error('model timed out');
      if (attempt || (e.status >= 400 && e.status < 500 && e.status !== 429)) throw new Error(`model call failed (${e.status ?? e.name})`);
      problem = e instanceof SyntaxError ? 'it was not valid JSON' : null;
    }
    if (attempt) throw new Error(`model gave an unusable answer: ${problem}`);
    if (problem) messages.push({ role: 'assistant', content: text }, { role: 'user', content: `That answer was rejected: ${problem}. Reply again with only the corrected JSON.` });
  }
}
