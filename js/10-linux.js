
window.HalcyonLinux = (() => {
  'use strict';

  const DEFAULT_WS = '';
  let healthCache = null;
  let healthAt = 0;

  let rpcWs = null;
  let rpcConnecting = null;
  let rpcQueue = Promise.resolve();
  let activeCapture = null;

  function getWsUrl() {
    const custom = (window.HalcyonState?.get?.('terminalWsUrl') || '').trim();
    return /^wss:\/\//i.test(custom) ? custom : '';
  }

  function getHttpBase() {
    return getWsUrl().replace(/^wss:/i, 'https:').replace(/^ws:/i, 'http:').replace(/\/+$/, '');
  }

  function getAuthHeaders() {
    const tok = (window.HalcyonState?.get?.('terminalToken') || '').trim();
    const h = { 'Content-Type': 'application/json' };
    if (tok) h['X-Terminal-Token'] = tok;
    return h;
  }

  async function probe(force = false) {
    if (!getWsUrl()) {
      healthCache = { ok: false, api: false, pty: false, home: '/root', workspace: '/tmp/halcyon-ws' };
      healthAt = Date.now();
      return healthCache;
    }
    if (!force && healthCache && Date.now() - healthAt < 30000) return healthCache;
    try {
      const c = new AbortController();
      const t = setTimeout(() => c.abort(), 3200);
      const r = await fetch(getHttpBase() + '/health', { signal: c.signal, cache: 'no-store' });
      clearTimeout(t);
      if (r.ok) {
        const j = await r.json();
        if (j && j.ok) {
          healthCache = { ok: true, api: !!j.api, pty: !!j.pty, home: j.home || '/home/guest', workspace: j.workspace || '/home/guest/workspace' };
          healthAt = Date.now();
          return healthCache;
        }
      }
    } catch { }
    healthCache = { ok: false, api: false, pty: false, home: '/root', workspace: '/tmp/halcyon-ws' };
    healthAt = Date.now();
    return healthCache;
  }

  function shQuote(s) {
    return "'" + String(s ?? '').replace(/'/g, "'\\''") + "'";
  }

  function u8ToB64(str) {
    const bytes = new TextEncoder().encode(String(str ?? ''));
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function b64ToStr(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    const bin = atob(clean);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }

  function ensureRpcWs() {
    if (rpcWs && rpcWs.readyState === WebSocket.OPEN) return Promise.resolve(rpcWs);
    if (rpcConnecting) return rpcConnecting;
    rpcConnecting = new Promise((resolve, reject) => {
      let settled = false;
      if (!getWsUrl()) throw new Error('Remote Linux is disabled. Configure a server you control in Settings first.');
      const ws = new WebSocket(getWsUrl());
      const timer = setTimeout(() => {
        if (!settled) { settled = true; try { ws.close(); } catch { } reject(new Error('Linux shell timeout')); }
      }, 7000);
      ws.onopen = () => {
        clearTimeout(timer);
        rpcWs = ws;
        if (!settled) { settled = true; resolve(ws); }
      };
      ws.onmessage = e => {
        if (!activeCapture) return;
        let chunk = '';
        try {
          const msg = JSON.parse(String(e.data || ''));
          if (msg.type === 'output' || msg.type === 'out') chunk = String(msg.data || '');
        } catch {
          chunk = String(e.data || '');
        }
        if (chunk) activeCapture.onData(chunk);
      };
      ws.onerror = () => {
        clearTimeout(timer);
        if (!settled) { settled = true; reject(new Error('Linux shell unreachable')); }
      };
      ws.onclose = () => {
        if (rpcWs === ws) rpcWs = null;
        if (activeCapture) {
          const cap = activeCapture;
          activeCapture = null;
          cap.fail(new Error('Linux connection closed'));
        }
      };
    }).finally(() => { rpcConnecting = null; });
    return rpcConnecting;
  }

  function wsExecRaw(shellCmd, timeoutMs = 15000) {
    const run = async () => {
      const ws = await ensureRpcWs();
      const id = 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      const startMark = `__SOD_S_${id}__`;
      const endMark = `__SOD_E_${id}:`;
      const wrapped = `printf '${startMark}\\n'; (${shellCmd}) 2>&1; __rc=$?; printf '\\n${endMark}%s__\\n' "$__rc"`;

      return new Promise((resolve, reject) => {
        let buf = '';
        const timer = setTimeout(() => {
          activeCapture = null;
          resolve({ ok: false, code: 124, stdout: extractBetween(buf, startMark, endMark), stderr: 'Command timed out', timedOut: true });
        }, timeoutMs);

        activeCapture = {
          onData(chunk) {
            buf += chunk;
            const endIdx = buf.indexOf(endMark);
            if (endIdx >= 0) {
              const tail = buf.slice(endIdx + endMark.length);
              const m = tail.match(/^(-?\d+)__/);
              if (m) {
                clearTimeout(timer);
                activeCapture = null;
                const code = Number(m[1]) || 0;
                const sIdx = buf.indexOf(startMark);
                let out = sIdx >= 0 ? buf.slice(sIdx + startMark.length, endIdx) : buf.slice(0, endIdx);
                out = out.replace(/^\r?\n/, '').replace(/\r?\n$/, '');
                resolve({ ok: code === 0, code, stdout: out, stderr: '' });
              }
            }
          },
          fail(err) {
            clearTimeout(timer);
            reject(err);
          }
        };

        try {
          ws.send(wrapped);
        } catch (err) {
          clearTimeout(timer);
          activeCapture = null;
          reject(err);
        }
      });
    };

    const next = rpcQueue.then(run, run);
    rpcQueue = next.catch(() => { });
    return next;
  }

  function extractBetween(buf, startMark, endMark) {
    const s = buf.indexOf(startMark);
    const e = buf.indexOf(endMark);
    if (s < 0) return buf;
    return buf.slice(s + startMark.length, e >= 0 ? e : undefined).trim();
  }

  async function exec(command, opts = {}) {
    const h = await probe();
    if (h.api) {
      const r = await fetch(getHttpBase() + '/api/exec', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          command,
          files: opts.files || undefined,
          cwd: opts.cwd || h.workspace,
          timeoutMs: opts.timeoutMs || 15000
        })
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }

    const cwd = opts.cwd || '/tmp/halcyon-ws';
    const parts = [`mkdir -p ${shQuote(cwd)}`];
    if (opts.files && typeof opts.files === 'object') {
      for (const [rel, content] of Object.entries(opts.files)) {
        const safeRel = String(rel || '').replace(/^\/+/, '').replace(/\.\.(\/|\\|$)/g, '');
        if (!safeRel) continue;
        const full = `${cwd}/${safeRel}`;
        const dir = full.slice(0, full.lastIndexOf('/'));
        if (dir) parts.push(`mkdir -p ${shQuote(dir)}`);
        parts.push(`printf '%s' ${shQuote(u8ToB64(content))} | base64 -d > ${shQuote(full)}`);
      }
    }
    parts.push(`cd ${shQuote(cwd)} && ${command}`);
    const started = Date.now();
    const res = await wsExecRaw(parts.join(' && '), opts.timeoutMs || 15000);
    return { ...res, cwd, durationMs: Date.now() - started };
  }

  async function listDir(remotePath) {
    const h = await probe();
    const target = remotePath || h.home || '/root';
    if (h.api) {
      const r = await fetch(`${getHttpBase()}/api/fs/list?path=${encodeURIComponent(target)}`, { headers: getAuthHeaders() });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }

    const py = `python3 -c 'import os,json,sys; p=os.path.realpath(os.path.expanduser(sys.argv[1])); out=[]\nfor n in sorted(os.listdir(p)):\n f=os.path.join(p,n)\n try:\n  s=os.lstat(f); d=os.path.isdir(f); out.append({"name":n,"path":f,"type":"dir" if d else "file","size":0 if d else s.st_size,"mtime":int(s.st_mtime*1000)})\n except Exception: pass\nprint(json.dumps({"ok":True,"path":p,"entries":out}))' ${shQuote(target)}`;
    const res = await wsExecRaw(py, 9000);
    try {
      const line = res.stdout.trim().split('\n').pop() || '{}';
      const parsed = JSON.parse(line);
      if (parsed.ok) return parsed;
    } catch { }

    const lsRes = await wsExecRaw(`cd ${shQuote(target)} && pwd && ls -1Ap`, 8000);
    const lines = lsRes.stdout.split('\n').filter(Boolean);
    const realPath = lines.shift() || target;
    const entries = lines.map(raw => {
      const isDir = raw.endsWith('/');
      const name = isDir ? raw.slice(0, -1) : raw;
      return { name, path: (realPath === '/' ? '' : realPath) + '/' + name, type: isDir ? 'dir' : 'file', size: 0, mtime: Date.now() };
    });
    return { ok: true, path: realPath, entries };
  }

  async function readFile(remotePath) {
    const h = await probe();
    if (h.api) {
      const r = await fetch(`${getHttpBase()}/api/fs/read?path=${encodeURIComponent(remotePath)}`, { headers: getAuthHeaders() });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }
    const res = await wsExecRaw(`base64 -w 0 ${shQuote(remotePath)} 2>/dev/null || base64 ${shQuote(remotePath)} | tr -d '\\n'`, 10000);
    if (!res.ok) throw new Error(res.stdout || 'Failed to read file');
    const content = b64ToStr(res.stdout.trim());
    return { ok: true, path: remotePath, size: content.length, isBinary: false, content };
  }

  async function writeFile(remotePath, content, { base64 = false } = {}) {
    const h = await probe();
    if (h.api) {
      const r = await fetch(getHttpBase() + '/api/fs/write', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ path: remotePath, content, base64 })
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }
    const b64 = base64 ? String(content || '') : u8ToB64(content);
    const dir = remotePath.slice(0, remotePath.lastIndexOf('/')) || '/';
    const res = await wsExecRaw(`mkdir -p ${shQuote(dir)} && printf '%s' ${shQuote(b64)} | base64 -d > ${shQuote(remotePath)}`, 10000);
    if (!res.ok) throw new Error(res.stdout || 'Write failed');
    return { ok: true, path: remotePath };
  }

  async function mkdir(remotePath) {
    const h = await probe();
    if (h.api) {
      const r = await fetch(getHttpBase() + '/api/fs/mkdir', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ path: remotePath })
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }
    const res = await wsExecRaw(`mkdir -p ${shQuote(remotePath)}`, 8000);
    if (!res.ok) throw new Error(res.stdout || 'mkdir failed');
    return { ok: true, path: remotePath };
  }

  async function deletePath(remotePath) {
    const h = await probe();
    if (h.api) {
      const r = await fetch(getHttpBase() + '/api/fs/delete', {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({ path: remotePath })
      });
      const j = await r.json();
      if (!r.ok || !j.ok) throw new Error(j.error || `HTTP ${r.status}`);
      return j;
    }
    if (!remotePath || remotePath === '/' || remotePath === '/root' || remotePath === '/home') {
      throw new Error('Cannot delete root directory');
    }
    const res = await wsExecRaw(`rm -rf ${shQuote(remotePath)}`, 8000);
    if (!res.ok) throw new Error(res.stdout || 'Delete failed');
    return { ok: true, path: remotePath };
  }

  function commandForFile(filename) {
    const f = String(filename || '');
    const ext = (f.split('.').pop() || '').toLowerCase();
    const q = shQuote(f);
    switch (ext) {
      case 'py': return `python3 ${q}`;
      case 'js': case 'mjs': case 'cjs': return `node ${q}`;
      case 'ts': return `(command -v tsx >/dev/null 2>&1 && tsx ${q}) || node --experimental-strip-types ${q}`;
      case 'sh': return `bash ${q}`;
      case 'c': return `gcc ${q} -O2 -o /tmp/halcyon_run && /tmp/halcyon_run`;
      case 'cpp': case 'cc': case 'cxx': return `g++ -std=c++17 ${q} -O2 -o /tmp/halcyon_run && /tmp/halcyon_run`;
      case 'go': return `go run ${q}`;
      case 'rb': return `ruby ${q}`;
      case 'php': return `php ${q}`;
      default: return '';
    }
  }

  return {
    getWsUrl,
    getHttpBase,
    probe,
    exec,
    listDir,
    readFile,
    writeFile,
    mkdir,
    deletePath,
    commandForFile
  };
})();

