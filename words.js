// Mind (play-style card) and Voice (trash talk). Coaching is not written by the
// model: the Gym tests it (see advise in public/gym.js).
// The model only writes sentences. Every number on screen comes from Scout, so
// any answer containing digits is rejected.
import { ask } from './llm.js';
import { habits } from './public/scout.js';

// The rival talks about moves, never about the person.
const PERSONAL = /\b(m[ae]n|wom[ae]n|girls?|boys?|guys?|ladies|lady|he|she|his|her|gender|male|female|gay|race|racial|black|white|asian|indian|muslim|hindu|christian|jewish|religio\w*|caste|dalit|brahmin|foreign\w*|accent|old|young|kid|age|fat|skinny|ugly|blind|deaf|crippled?|disab\w*|retard\w*|stupid|dumb|idiot|moron|loser|pathetic|kill|die|dead|hate|personality|psycholog\w*)\b/i;
export function unsafe(text) {
  if (typeof text !== 'string' || !text.trim() || text.length > 400) return 'every line must be a short non-empty string';
  if (/\d|%/.test(text)) return 'do not use digits or percentages';
  const hit = text.match(PERSONAL);
  if (hit) return `talk only about moves, never the person (found "${hit[0]}")`;
}
const firstProblem = (list) => list.map(unsafe).find(Boolean);

const RULES = `Rules: talk only about the moves listed, never about the person or who they might be (no gender, age, race, religion, caste, region, body, disability, intelligence or personality). No digits or percentages. Invent nothing that is not in the data. Plain, short sentences.`;

export async function writeWords({ adapter, profile, options }) {
  const found = habits(profile, adapter, 5);
  const data = found.map((h, i) => `${i}. ${h.text}`).join('\n') || 'No strong habits found yet.';
  const top = Object.entries(profile.groups['']).sort((a, b) => b[1] - a[1]).map(([m]) => adapter.say(m)).join(', ');
  const base = `${adapter.describe()}\n\nWHAT THE PLAYER DOES (measured)\n${data}\nMoves from most to least used: ${top}\n\n${RULES}\n`;
  // The card may only describe moves the player really made.
  const unused = adapter.moves.filter((m) => m !== adapter.rest && adapter.say(m) === m && !profile.groups[''][m]);
  const invented = (text) => { const m = unused.find((u) => new RegExp(`\\b${u}`, 'i').test(text)); return m && `the player never used ${m}, so do not mention it`; };
  const options_ = adapter.moves.filter((m) => m !== adapter.rest);
  const [style, voice] = await Promise.allSettled([
    ask(`${base}\nWrite a play-style card. Reply with only JSON: {"title": "two or three word name for this play style", "text": "one sentence of at most sixteen words on how they play, written to the player as you"}`,
      (d) => firstProblem([d.title, d.text]) ?? invented(`${d.title} ${d.text}`), options),
    ask(`${base}\nYou voice a cocky but friendly rival. Write one spoken line of under nine words for each move, said just after you correctly predicted that move. Reply with only JSON: {${options_.map((m) => `"${m}": "..."`).join(', ')}}`,
      (d) => firstProblem(options_.map((m) => d[m])), options),
  ]);
  for (const r of [style, voice]) if (r.status === 'rejected') console.error('words:', r.reason.message);
  return {
    style: style.value ? { title: style.value.title, text: style.value.text } : null,
    voice: voice.value ?? {},
  };
}
