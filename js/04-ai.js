
window.WavedAI = (() => {
  'use strict';

  const MODELS = [
    { id: 'gemini-3.8-flash', label: '3.8 Flash' },
    { id: 'gemini-3.6-flash', label: '3.6 Flash' },
    { id: 'gemini-3.5-flash-lite', label: '3.5 Lite' }
  ];

  // No API key is embedded in this file. AI requests require a key entered by the user.
  const resolveKey = () => (window.WavedState.get('aiApiKey') || '').trim();

  const BASE = 'https://generativelanguage.googleapis.com/v1beta/models/';
  const RETRY = [400, 403, 404, 429, 500, 502, 503, 504];

  function bodyFor(contents, system) {
    return {
      ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
      contents,
      generationConfig: { maxOutputTokens: 8192 }
    };
  }

  function partsText(payload) {
    let out = '';
    for (const cand of payload.candidates || []) {
      for (const part of cand.content?.parts || []) {
        if (part.thought === true) continue;
        if (typeof part.text === 'string') out += part.text;
      }
    }
    return out;
  }

  async function viaWisp(model, body) {
    const res = await window.WavedNet.wisp(`${BASE}${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': resolveKey() },
      body: JSON.stringify(body),
      timeoutMs: 45000,
      lane: 'bulk'
    });
    return JSON.parse(window.WavedNet.dec.decode(res.bytes));
  }

  async function stream({ contents, system, model, signal, onText, onStatus }) {
    if (!resolveKey()) throw new Error('Add your own Gemini API key in Settings → Halcyon AI before using AI.');
    const preferred = model || window.WavedState.get('aiModel') || MODELS[0].id;
    const order = [preferred, ...MODELS.map(m => m.id).filter(id => id !== preferred)];
    const body = bodyFor(contents, system);
    let generated = '';
    let usedModel = preferred;
    let lastErr = null;

    for (let i = 0; i < order.length; i++) {
      const mid = order[i];
      if (i > 0 && onStatus) onStatus('switching to ' + mid + '…');
      let res = null;
      try {
        res = await fetch(`${BASE}${encodeURIComponent(mid)}:streamGenerateContent?alt=sse`, {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': resolveKey(), Accept: 'text/event-stream' },
          body: JSON.stringify(body)
        });
      } catch (err) {
        if (err?.name === 'AbortError') throw err;

        if (onStatus) onStatus('routing through proxy…');
        try {
          const data = await viaWisp(mid, body);
          if (data.error) throw new Error(data.error.message || 'API error');
          generated = partsText(data);
          if (onText) onText(generated);
          return { text: generated, model: mid };
        } catch (e2) { lastErr = e2; continue; }
      }

      if (!res.ok) {
        let detail = '';
        try { detail = (await res.json())?.error?.message || ''; } catch { }
        lastErr = new Error(res.status === 429 ? 'Rate limit hit. Add your own key in Settings → Halcyon AI.' : (detail || `HTTP ${res.status}`));
        if (!RETRY.includes(res.status) || i === order.length - 1) throw lastErr;
        continue;
      }

      usedModel = mid;
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = '';
      const handle = raw => {
        const data = raw.split(/\r?\n/).filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n').trim();
        if (!data || data === '[DONE]') return;
        let payload;
        try { payload = JSON.parse(data); } catch { return; }
        if (payload.error) throw new Error(payload.error.message || 'Stream error');
        const t = partsText(payload);
        if (t) { generated += t; if (onText) onText(generated); }
      };
      while (true) {
        const { value, done } = await reader.read();
        if (value) buf += decoder.decode(value, { stream: !done });
        const chunks = buf.split(/\r?\n\r?\n/);
        buf = chunks.pop() || '';
        for (const c of chunks) handle(c);
        if (done) { if (buf.trim()) handle(buf); break; }
      }
      return { text: generated, model: usedModel };
    }
    throw lastErr || new Error('Request failed');
  }

  return { MODELS, resolveKey, stream };
})();

