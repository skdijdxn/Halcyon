// Halcyon AI runs on Surge, the AI chat by Itsuki's Chat Hub. Surge's servers hold the key, so nobody needs one of their own.
// contents: [{ role: 'user' | 'model', parts: [{ text }] }]
window.HalcyonAI = (() => {
  'use strict';
  const SERVERS = ['https://surge-a1.pages.dev', 'https://surge.jace01b.workers.dev'];   // the second is the backup
  const MODELS = [
    { id: 'openai/gpt-oss-120b', label: 'Surge Smart' },
    { id: 'openai/gpt-oss-20b', label: 'Surge Fast' },
    { id: 'qwen/qwen3.8-27b', label: 'Surge Qwen' }
  ];
  const ABOUT = 'You are Halcyon AI, the assistant built into Halcyon, a desktop that runs in the browser. You are powered by Surge. Answer in the language the person writes in. Be clear, friendly and direct, and use Markdown when it helps.';
  const down = new Map(), tired = new Map(), later = (m, k) => (m.get(k) || 0) > Date.now();
  const wait = s => { let t = 0; for (const [, n, u] of String(s || '').matchAll(/([\d.]+)(ms|h|m|s)/g)) t += n * { h: 3600, m: 60, s: 1, ms: .001 }[u]; return t; };
  const soon = s => s >= 3600 ? 'in a few hours' : s >= 90 ? `in about ${Math.ceil(s / 60)} minutes` : `in ${Math.max(1, Math.ceil(s))} seconds`;
  const size = ms => ms.reduce((n, m) => n + m.content.length / 3.4 + 6, 0);   // a rough count of tokens

  // cap: the most tokens this model takes in one go. Older messages go first, then the longest one is cut.
  function fit(messages, cap) {
    const out = messages.map(m => ({ ...m })), room = cap - 900;
    while (size(out) > room && out.length > 2) out.splice(1, 1);
    const over = size(out) - room; if (over > 0) { const m = out.reduce((a, b) => b.content.length > a.content.length ? b : a), cut = Math.ceil(over * 3.4) + 40, keep = Math.max(200, m.content.length - cut), tail = Math.floor(keep * .25); m.content = m.content.slice(0, keep - tail) + '\n[\u2026shortened\u2026]\n' + m.content.slice(-tail); }
    return { messages: out, max: Math.max(400, Math.min(4096, Math.floor(cap - size(out) - 60))) };
  }

  async function stream({ contents, system, model, signal, onText, onStatus }) {
    const first = MODELS.some(m => m.id === model) ? model : pick(), order = [first, ...MODELS.map(m => m.id).filter(id => id !== first)];
    const all = [{ role: 'system', content: system || ABOUT }, ...contents.map(c => ({ role: c.role === 'model' ? 'assistant' : 'user', content: c.parts.map(p => p.text).join('\n') }))];
    let last = null, blocked = 0;
    const servers = [...SERVERS.filter(s => !later(down, s)), ...SERVERS.filter(s => later(down, s))];
    for (const server of servers) {
      const list = order.filter(m => !later(tired, m));
      for (const id of list.length ? list : order) {
        let cap = 0, plain = false;
        for (let go = 0; go < 3; go++) {
          const f = fit(all, cap || 120000), body = { model: id, stream: true, messages: f.messages, max_completion_tokens: f.max };
          if (!plain && /gpt-oss/.test(id)) body.reasoning_effort = 'low'; if (!plain && /qwen/.test(id)) body.reasoning_format = 'parsed';
          const c = new AbortController(), stop = () => c.abort(), t = setTimeout(stop, 30000); if (signal?.aborted) throw new DOMException('Stopped', 'AbortError'); signal?.addEventListener('abort', stop);
          let res; try { res = await fetch(server + '/openai/v1/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: c.signal }); }
          catch (e) { signal?.removeEventListener('abort', stop); if (signal?.aborted) throw e; blocked++; last = new Error('net'); down.set(server, Date.now() + 90000); onStatus?.('Trying the backup server\u2026'); go = 9; continue; } finally { clearTimeout(t); }
          try {
            if (res.ok) { const text = await read(res, onText, onStatus); if (text.trim()) return { text, model: id }; last = new Error('Surge sent an empty answer. Try again.'); break; }
          } finally { signal?.removeEventListener('abort', stop); }
          let say = ''; try { say = (await res.json())?.error?.message || ''; } catch { }
          last = new Error(say || `Surge answered with an error (${res.status}).`);
          const lim = +(/Limit (\d+)/i.exec(say) || [])[1];
          if (res.status === 400 && !plain && /reasoning|unsupported|not supported|property/i.test(say)) { plain = true; continue; }
          if ((res.status === 413 || /too large|reduce/i.test(say)) && lim && !cap) { cap = lim; continue; }
          if (res.status === 429) { const s = Math.min(3600, Math.max(5, wait((/try again in ([\dhms.]+)/i.exec(say) || [])[1]) || +res.headers.get('retry-after') || 30)); tired.set(id, Date.now() + s * 1000); last = new Error(/day/i.test(say) ? `Surge has reached its limit for now. Try again ${soon(s)}.` : `Surge is busy. Try again ${soon(s)}.`); if (/^Slow down|your share|Everyone has used/i.test(say)) throw new Error(say); break; }
          if (res.status >= 500 || res.status === 403) { down.set(server, Date.now() + 60000); go = 9; }
          else if (res.status !== 404 && res.status !== 413) throw last;
          break;
        }
        if (later(down, server)) break; onStatus?.('Trying another model\u2026');
      }
    }
    throw blocked && last?.message === 'net' ? new Error('Couldn\u2019t reach Surge. Check your connection. A filter on this network may be blocking it.') : last || new Error('Surge didn\u2019t answer. Try again.');
  }
  async function read(res, onText, onStatus) {
    const r = res.body.getReader(), dec = new TextDecoder(); let buf = '', text = '', thinking = false;
    for (;;) {
      const { value, done } = await r.read(); if (value) buf += dec.decode(value, { stream: true });
      const lines = buf.split('\n'); buf = done ? '' : lines.pop();
      for (const l of lines) {
        if (!l.startsWith('data:')) continue; const s = l.slice(5).trim(); if (!s || s === '[DONE]') continue;
        let j; try { j = JSON.parse(s); } catch { continue; } if (j.error) throw new Error(j.error.message || 'Surge stopped answering.');
        const d = j.choices?.[0]?.delta || {}; if (d.content) { text += d.content; onText?.(text); } else if (d.reasoning && !thinking && !text) { thinking = true; onStatus?.('Thinking\u2026'); }
      }
      if (done) return text;
    }
  }
  const pick = () => { const m = window.HalcyonState?.get('aiModel'); return MODELS.some(x => x.id === m) ? m : MODELS[0].id; };
  async function test() { for (const s of SERVERS) { const t = performance.now(); try { const r = await fetch(s + '/health', { cache: 'no-store', signal: AbortSignal.timeout(8000) }); if (r.ok) return { ok: true, ms: Math.round(performance.now() - t), backup: s !== SERVERS[0] }; } catch { } } return { ok: false }; }
  return { MODELS, stream, test, get model() { return pick(); } };
})();
