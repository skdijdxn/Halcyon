
(() => {
  'use strict';

  const TERMINAL_WS_URL = '';

  const ANSI_16 = [
    '#181b22', '#e06c75', '#6cd696', '#e5c07b', '#61afef', '#c678dd', '#56b6c2', '#e5e9f0',
    '#6d7686', '#ff7b86', '#89e8ae', '#f2d394', '#8ac5ff', '#dba0f0', '#7fd7e3', '#ffffff'
  ];

  const ANSI_COLORS = {
    30: '#5c6370', 31: '#e06c75', 32: '#6cd696', 33: '#e5c07b',
    34: '#61afef', 35: '#c678dd', 36: '#56b6c2', 37: '#e5e9f0',
    90: '#7c8594', 91: '#ff7b86', 92: '#89e8ae', 93: '#f2d394',
    94: '#8ac5ff', 95: '#dba0f0', 96: '#7fd7e3', 97: '#ffffff'
  };

  function color256(n) {
    if (n < 16) return ANSI_16[n] || '#e5e9f0';
    if (n >= 232) {
      const g = 8 + (n - 232) * 10;
      return `rgb(${g},${g},${g})`;
    }
    const idx = n - 16;
    const r = Math.floor(idx / 36);
    const g = Math.floor((idx % 36) / 6);
    const b = idx % 6;
    const map = [0, 95, 135, 175, 215, 255];
    return `rgb(${map[r]},${map[g]},${map[b]})`;
  }

  function escHtml(s) {
    return String(s).replace(/[&<>]/g, ch => (ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : '&gt;'));
  }

  class HalcyonPtyScreen {
    constructor(viewportEl, onSendInput, onTitle) {
      this.el = viewportEl;
      this.onSend = onSendInput;
      this.onTitle = onTitle;
      this.cols = 96;
      this.rows = 28;
      this.cx = 0;
      this.cy = 0;
      this.saved = { cx: 0, cy: 0 };
      this.scrollTop = 0;
      this.scrollBottom = this.rows - 1;
      this.cursorVisible = true;
      this.appCursorKeys = false;
      this.inAlt = false;
      this.scrollback = [];
      this.viewOffset = 0;
      this.maxScrollback = 1400;
      this.attr = { fg: '', bg: '', bold: false, dim: false, italic: false, ul: false, inv: false };
      this.grid = this._makeGrid(this.rows, this.cols);
      this.altSaved = null;
      this._state = 'normal';
      this._csi = '';
      this._osc = '';
      this._dirty = true;
      this._raf = 0;
      this._wrapPending = false;
    }

    _blankCell() {
      return { ch: ' ', fg: '', bg: '', bold: false, dim: false, italic: false, ul: false, inv: false };
    }

    _blankRow(cols) {
      const row = new Array(cols);
      for (let i = 0; i < cols; i++) row[i] = this._blankCell();
      return row;
    }

    _makeGrid(rows, cols) {
      const g = new Array(rows);
      for (let r = 0; r < rows; r++) g[r] = this._blankRow(cols);
      return g;
    }

    resize(cols, rows) {
      cols = Math.max(24, Math.min(220, cols | 0));
      rows = Math.max(8, Math.min(80, rows | 0));
      if (cols === this.cols && rows === this.rows) return false;
      const next = this._makeGrid(rows, cols);
      const copyR = Math.min(this.rows, rows);
      const copyC = Math.min(this.cols, cols);
      for (let r = 0; r < copyR; r++) {
        for (let c = 0; c < copyC; c++) next[r][c] = this.grid[r][c];
      }
      this.grid = next;
      this.cols = cols;
      this.rows = rows;
      this.scrollTop = 0;
      this.scrollBottom = rows - 1;
      this.cx = Math.min(this.cx, cols - 1);
      this.cy = Math.min(this.cy, rows - 1);
      this._wrapPending = false;
      this._scheduleRender();
      return true;
    }

    clearAll() {
      this.grid = this._makeGrid(this.rows, this.cols);
      this.scrollback.length = 0;
      this.viewOffset = 0;
      this.cx = 0;
      this.cy = 0;
      this._wrapPending = false;
      this._scheduleRender();
    }

    scrollBy(deltaLines) {
      if (this.inAlt) return;
      this.viewOffset = Math.max(0, Math.min(this.scrollback.length, this.viewOffset + deltaLines));
      this._scheduleRender();
    }

    _scrollUp(n = 1) {
      const top = this.scrollTop, bot = this.scrollBottom;
      for (let k = 0; k < n; k++) {
        const removed = this.grid.splice(top, 1)[0];
        if (!this.inAlt && top === 0 && bot === this.rows - 1 && removed) {
          this.scrollback.push(removed);
          if (this.scrollback.length > this.maxScrollback) this.scrollback.shift();
        }
        this.grid.splice(bot, 0, this._blankRow(this.cols));
      }
    }

    _scrollDown(n = 1) {
      const top = this.scrollTop, bot = this.scrollBottom;
      for (let k = 0; k < n; k++) {
        this.grid.splice(bot, 1);
        this.grid.splice(top, 0, this._blankRow(this.cols));
      }
    }

    _lineFeed() {
      this._wrapPending = false;
      if (this.cy === this.scrollBottom) {
        this._scrollUp(1);
      } else if (this.cy < this.rows - 1) {
        this.cy++;
      }
    }

    _putChar(ch) {
      if (this._wrapPending) {
        this.cx = 0;
        this._lineFeed();
      }
      const a = this.attr;
      this.grid[this.cy][this.cx] = {
        ch,
        fg: a.fg, bg: a.bg,
        bold: a.bold, dim: a.dim, italic: a.italic, ul: a.ul, inv: a.inv
      };
      if (this.cx >= this.cols - 1) {
        this._wrapPending = true;
      } else {
        this.cx++;
      }
    }

    _applySgr(params) {
      if (!params.length) params = [0];
      for (let i = 0; i < params.length; i++) {
        const p = params[i] || 0;
        if (p === 0) {
          this.attr = { fg: '', bg: '', bold: false, dim: false, italic: false, ul: false, inv: false };
        } else if (p === 1) this.attr.bold = true;
        else if (p === 2) this.attr.dim = true;
        else if (p === 3) this.attr.italic = true;
        else if (p === 4) this.attr.ul = true;
        else if (p === 7) this.attr.inv = true;
        else if (p === 22) { this.attr.bold = false; this.attr.dim = false; }
        else if (p === 23) this.attr.italic = false;
        else if (p === 24) this.attr.ul = false;
        else if (p === 27) this.attr.inv = false;
        else if (p >= 30 && p <= 37) this.attr.fg = ANSI_16[p - 30];
        else if (p === 39) this.attr.fg = '';
        else if (p >= 40 && p <= 47) this.attr.bg = ANSI_16[p - 40];
        else if (p === 49) this.attr.bg = '';
        else if (p >= 90 && p <= 97) this.attr.fg = ANSI_16[p - 90 + 8];
        else if (p >= 100 && p <= 107) this.attr.bg = ANSI_16[p - 100 + 8];
        else if (p === 38 || p === 48) {
          const isFg = p === 38;
          const mode = params[i + 1];
          if (mode === 5 && params[i + 2] !== undefined) {
            const col = color256(params[i + 2]);
            if (isFg) this.attr.fg = col; else this.attr.bg = col;
            i += 2;
          } else if (mode === 2 && params[i + 4] !== undefined) {
            const col = `rgb(${params[i + 2]},${params[i + 3]},${params[i + 4]})`;
            if (isFg) this.attr.fg = col; else this.attr.bg = col;
            i += 4;
          }
        }
      }
    }

    _enterAlt() {
      if (this.inAlt) return;
      this.altSaved = {
        grid: this.grid, cx: this.cx, cy: this.cy,
        scrollTop: this.scrollTop, scrollBottom: this.scrollBottom
      };
      this.inAlt = true;
      this.viewOffset = 0;
      this.grid = this._makeGrid(this.rows, this.cols);
      this.cx = 0; this.cy = 0;
      this.scrollTop = 0; this.scrollBottom = this.rows - 1;
      this._wrapPending = false;
    }

    _leaveAlt() {
      if (!this.inAlt || !this.altSaved) return;
      this.grid = this.altSaved.grid;
      this.cx = Math.min(this.altSaved.cx, this.cols - 1);
      this.cy = Math.min(this.altSaved.cy, this.rows - 1);
      this.scrollTop = 0;
      this.scrollBottom = this.rows - 1;
      this.altSaved = null;
      this.inAlt = false;
      this._wrapPending = false;

      if (this.grid.length !== this.rows || (this.grid[0] && this.grid[0].length !== this.cols)) {
        const g = this._makeGrid(this.rows, this.cols);
        for (let r = 0; r < Math.min(g.length, this.grid.length); r++) {
          for (let c = 0; c < Math.min(this.cols, this.grid[r].length); c++) g[r][c] = this.grid[r][c];
        }
        this.grid = g;
      }
    }

    _handleCsi(seq, finalCh) {
      const priv = seq.startsWith('?');
      const clean = priv ? seq.slice(1) : seq.replace(/^[><=!]/, '');
      const params = clean ? clean.split(';').map(x => (x === '' ? 0 : parseInt(x, 10) || 0)) : [];
      const p1 = params[0] || 0;
      const p2 = params[1] || 0;

      if (priv) {
        const on = finalCh === 'h';
        if (finalCh === 'h' || finalCh === 'l') {
          for (const code of params) {
            if (code === 25) this.cursorVisible = on;
            else if (code === 1) this.appCursorKeys = on;
            else if (code === 1049 || code === 1047 || code === 47) {
              if (on) this._enterAlt(); else this._leaveAlt();
            }
          }
        }
        return;
      }

      switch (finalCh) {
        case 'm': this._applySgr(params); break;
        case 'A': this.cy = Math.max(this.scrollTop, this.cy - (p1 || 1)); this._wrapPending = false; break;
        case 'B': this.cy = Math.min(this.scrollBottom, this.cy + (p1 || 1)); this._wrapPending = false; break;
        case 'C': this.cx = Math.min(this.cols - 1, this.cx + (p1 || 1)); this._wrapPending = false; break;
        case 'D': this.cx = Math.max(0, this.cx - (p1 || 1)); this._wrapPending = false; break;
        case 'E': this.cy = Math.min(this.scrollBottom, this.cy + (p1 || 1)); this.cx = 0; this._wrapPending = false; break;
        case 'F': this.cy = Math.max(this.scrollTop, this.cy - (p1 || 1)); this.cx = 0; this._wrapPending = false; break;
        case 'G': case '`': this.cx = Math.max(0, Math.min(this.cols - 1, (p1 || 1) - 1)); this._wrapPending = false; break;
        case 'd': this.cy = Math.max(0, Math.min(this.rows - 1, (p1 || 1) - 1)); this._wrapPending = false; break;
        case 'H': case 'f':
          this.cy = Math.max(0, Math.min(this.rows - 1, (p1 || 1) - 1));
          this.cx = Math.max(0, Math.min(this.cols - 1, (p2 || 1) - 1));
          this._wrapPending = false;
          break;
        case 'J': {
          if (p1 === 0) {
            for (let c = this.cx; c < this.cols; c++) this.grid[this.cy][c] = this._blankCell();
            for (let r = this.cy + 1; r < this.rows; r++) this.grid[r] = this._blankRow(this.cols);
          } else if (p1 === 1) {
            for (let r = 0; r < this.cy; r++) this.grid[r] = this._blankRow(this.cols);
            for (let c = 0; c <= this.cx; c++) this.grid[this.cy][c] = this._blankCell();
          } else if (p1 === 2 || p1 === 3) {
            this.grid = this._makeGrid(this.rows, this.cols);
            if (p1 === 3) this.scrollback.length = 0;
          }
          break;
        }
        case 'K': {
          const row = this.grid[this.cy];
          if (p1 === 0) { for (let c = this.cx; c < this.cols; c++) row[c] = this._blankCell(); }
          else if (p1 === 1) { for (let c = 0; c <= this.cx; c++) row[c] = this._blankCell(); }
          else if (p1 === 2) { this.grid[this.cy] = this._blankRow(this.cols); }
          break;
        }
        case 'X': {
          const count = p1 || 1;
          for (let c = this.cx; c < Math.min(this.cols, this.cx + count); c++) this.grid[this.cy][c] = this._blankCell();
          break;
        }
        case 'L': {
          const n = Math.min(p1 || 1, this.scrollBottom - this.cy + 1);
          for (let k = 0; k < n; k++) {
            this.grid.splice(this.scrollBottom, 1);
            this.grid.splice(this.cy, 0, this._blankRow(this.cols));
          }
          break;
        }
        case 'M': {
          const n = Math.min(p1 || 1, this.scrollBottom - this.cy + 1);
          for (let k = 0; k < n; k++) {
            this.grid.splice(this.cy, 1);
            this.grid.splice(this.scrollBottom, 0, this._blankRow(this.cols));
          }
          break;
        }
        case 'P': {
          const n = Math.min(p1 || 1, this.cols - this.cx);
          const row = this.grid[this.cy];
          row.splice(this.cx, n);
          for (let k = 0; k < n; k++) row.push(this._blankCell());
          break;
        }
        case '@': {
          const n = Math.min(p1 || 1, this.cols - this.cx);
          const row = this.grid[this.cy];
          for (let k = 0; k < n; k++) { row.splice(this.cx, 0, this._blankCell()); row.pop(); }
          break;
        }
        case 'S': this._scrollUp(p1 || 1); break;
        case 'T': this._scrollDown(p1 || 1); break;
        case 'r': {
          const top = Math.max(0, (p1 || 1) - 1);
          const bot = Math.min(this.rows - 1, (p2 || this.rows) - 1);
          if (top < bot) { this.scrollTop = top; this.scrollBottom = bot; }
          this.cx = 0; this.cy = 0; this._wrapPending = false;
          break;
        }
        case 's': this.saved = { cx: this.cx, cy: this.cy }; break;
        case 'u': this.cx = Math.min(this.cols - 1, this.saved.cx); this.cy = Math.min(this.rows - 1, this.saved.cy); break;
        case 'n':
          if (p1 === 6 && this.onSend) this.onSend(`\x1b[${this.cy + 1};${this.cx + 1}R`);
          break;
      }
    }

    write(data) {
      const s = String(data || '');
      if (!s) return;
      this.viewOffset = 0;
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        const code = s.charCodeAt(i);

        if (this._state === 'normal') {
          if (code === 0x1b) { this._state = 'esc'; continue; }
          if (code === 0x0d) { this.cx = 0; this._wrapPending = false; continue; }
          if (code === 0x0a || code === 0x0b || code === 0x0c) { this._lineFeed(); continue; }
          if (code === 0x08) { this._wrapPending = false; if (this.cx > 0) this.cx--; continue; }
          if (code === 0x09) {
            this._wrapPending = false;
            const nextTab = Math.min(this.cols - 1, ((this.cx >> 3) + 1) << 3);
            this.cx = nextTab;
            continue;
          }
          if (code < 0x20 || code === 0x7f) continue;
          this._putChar(ch);
        } else if (this._state === 'esc') {
          if (ch === '[') { this._state = 'csi'; this._csi = ''; }
          else if (ch === ']') { this._state = 'osc'; this._osc = ''; }
          else if (ch === '(' || ch === ')' || ch === '*' || ch === '+') { this._state = 'charset'; }
          else if (ch === '7') { this.saved = { cx: this.cx, cy: this.cy }; this._state = 'normal'; }
          else if (ch === '8') { this.cx = this.saved.cx; this.cy = this.saved.cy; this._state = 'normal'; }
          else if (ch === 'D') { this._lineFeed(); this._state = 'normal'; }
          else if (ch === 'E') { this.cx = 0; this._lineFeed(); this._state = 'normal'; }
          else if (ch === 'M') {
            if (this.cy === this.scrollTop) this._scrollDown(1);
            else if (this.cy > 0) this.cy--;
            this._state = 'normal';
          } else if (ch === 'c') { this.clearAll(); this._state = 'normal'; }
          else { this._state = 'normal'; }
        } else if (this._state === 'charset') {
          this._state = 'normal';
        } else if (this._state === 'csi') {
          if (code >= 0x40 && code <= 0x7e) {
            this._handleCsi(this._csi, ch);
            this._state = 'normal';
          } else {
            this._csi += ch;
            if (this._csi.length > 64) this._state = 'normal';
          }
        } else if (this._state === 'osc') {
          if (code === 0x07) {
            this._finishOsc();
            this._state = 'normal';
          } else if (code === 0x1b) {
            this._state = 'osc_esc';
          } else {
            this._osc += ch;
            if (this._osc.length > 512) this._state = 'normal';
          }
        } else if (this._state === 'osc_esc') {
          if (ch === '\\') this._finishOsc();
          this._state = 'normal';
        }
      }
      this._scheduleRender();
    }

    _finishOsc() {
      const m = this._osc.match(/^(?:0|2);(.*)$/);
      if (m && this.onTitle) this.onTitle(m[1]);
    }

    _scheduleRender() {
      this._dirty = true;
      if (this._raf) return;
      this._raf = requestAnimationFrame(() => {
        this._raf = 0;
        if (this._dirty) this.render();
      });
    }

    render() {
      this._dirty = false;
      const totalSb = this.inAlt ? 0 : this.scrollback.length;
      const startRow = Math.max(0, totalSb - this.viewOffset);
      const showCursor = this.cursorVisible && this.viewOffset === 0;
      const linesHtml = new Array(this.rows);

      for (let r = 0; r < this.rows; r++) {
        const abs = startRow + r;
        const row = (!this.inAlt && abs < totalSb) ? this.scrollback[abs] : this.grid[abs - totalSb];
        if (!row) { linesHtml[r] = ''; continue; }
        let out = '';
        let openStyle = '';
        let buf = '';
        const flush = () => {
          if (!buf) return;
          if (openStyle) out += `<span style="${openStyle}">${escHtml(buf)}</span>`;
          else out += escHtml(buf);
          buf = '';
        };
        for (let c = 0; c < this.cols; c++) {
          const cell = row[c] || this._blankCell();
          const isCur = showCursor && r === this.cy && c === this.cx;
          let fg = cell.inv ? (cell.bg || '#0a0c12') : cell.fg;
          let bg = cell.inv ? (cell.fg || '#e5e9f0') : cell.bg;
          if (isCur) {
            fg = '#0a0c12';
            bg = '#ffffff';
          }
          let st = '';
          if (fg) st += `color:${fg};`;
          if (bg) st += `background:${bg};`;
          if (cell.bold) st += 'font-weight:700;';
          if (cell.dim && !isCur) st += 'opacity:0.6;';
          if (cell.italic) st += 'font-style:italic;';
          if (cell.ul) st += 'text-decoration:underline;';
          if (st !== openStyle) {
            flush();
            openStyle = st;
          }
          buf += cell.ch;
        }
        flush();
        linesHtml[r] = out;
      }

      this.el.innerHTML = linesHtml.join('\n');
    }

    keyToSeq(e) {
      const k = e.key;
      if (e.ctrlKey && !e.altKey && !e.metaKey) {
        const low = k.toLowerCase();
        if (low === 'c' && window.getSelection()?.toString()) return null;
        if (low === 'v') return null;
        if (low.length === 1 && low >= 'a' && low <= 'z') {
          return String.fromCharCode(low.charCodeAt(0) - 96);
        }
        if (k === '[') return '\x1b';
        if (k === '\\') return '\x1c';
        if (k === ']') return '\x1d';
        if (k === ' ') return '\x00';
      }
      const app = this.appCursorKeys;
      switch (k) {
        case 'Enter': return '\r';
        case 'Backspace': return '\x7f';
        case 'Tab': return e.shiftKey ? '\x1b[Z' : '\t';
        case 'Escape': return '\x1b';
        case 'ArrowUp': return app ? '\x1bOA' : '\x1b[A';
        case 'ArrowDown': return app ? '\x1bOB' : '\x1b[B';
        case 'ArrowRight': return app ? '\x1bOC' : '\x1b[C';
        case 'ArrowLeft': return app ? '\x1bOD' : '\x1b[D';
        case 'Home': return '\x1b[H';
        case 'End': return '\x1b[F';
        case 'Insert': return '\x1b[2~';
        case 'Delete': return '\x1b[3~';
        case 'PageUp': return '\x1b[5~';
        case 'PageDown': return '\x1b[6~';
        case 'F1': return '\x1bOP';
        case 'F2': return '\x1bOQ';
        case 'F3': return '\x1bOR';
        case 'F4': return '\x1bOS';
        case 'F5': return '\x1b[15~';
        case 'F6': return '\x1b[17~';
        case 'F7': return '\x1b[18~';
        case 'F8': return '\x1b[19~';
        case 'F9': return '\x1b[20~';
        case 'F10': return '\x1b[21~';
        case 'F11': return '\x1b[23~';
        case 'F12': return '\x1b[24~';
      }
      if (k.length === 1) {
        return e.altKey ? ('\x1b' + k) : k;
      }
      return '';
    }

    destroy() {
      if (this._raf) cancelAnimationFrame(this._raf);
    }
  }

  function stripOsc(s) {
    return String(s || '')
      .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
      .replace(/\x1b\([A-Z]/g, '')
      .replace(/\x1b\[[?0-9;]*[A-HJKSTfhlmnsu]/g, m => (m.endsWith('m') || m.endsWith('J') || m.endsWith('H') ? m : ''))
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '');
  }

  function appendAnsi(outEl, rawChunk) {
    const clean = stripOsc(rawChunk);
    if (!clean) return;
    if (clean.includes('\x1b[2J')) outEl.innerHTML = '';
    const text = clean.replace(/\x1b\[[0-9;]*[JH]/g, '');
    const parts = text.split(/(\x1b\[[0-9;]*m)/g);
    let curColor = '';
    let curBold = false;
    const line = document.createElement('div');
    line.className = 'term-line out';

    for (const part of parts) {
      const m = part.match(/^\x1b\[([0-9;]*)m$/);
      if (m) {
        const codes = (m[1] || '0').split(';').map(Number);
        for (const c of codes) {
          if (c === 0) { curColor = ''; curBold = false; }
          else if (c === 1) curBold = true;
          else if (ANSI_COLORS[c]) curColor = ANSI_COLORS[c];
        }
        continue;
      }
      if (!part) continue;
      const span = document.createElement('span');
      span.textContent = part;
      if (curColor) span.style.color = curColor;
      if (curBold) span.style.fontWeight = '600';
      line.appendChild(span);
    }

    if (line.childNodes.length) outEl.appendChild(line);
    if (outEl.childNodes.length > 2200) {
      while (outEl.childNodes.length > 1600) outEl.removeChild(outEl.firstChild);
    }
    const box = outEl.closest('.tx-scroll') || outEl; box.scrollTop = box.scrollHeight;
  }

  window.HalcyonWM.registerApp({
    id: 'terminal',
    name: 'Terminal',
    short: 'Terminal',
    title: 'Terminal',
    width: 820,
    height: 520,
    multiInstance: true,
    mount(container, win) {
      let ws = null;
      let connected = false;
      let ptyMode = false;
      let closedByUser = false;
      let reconnectTimer = 0;
      let currentDir = '~';
      const history = [];
      let histIdx = -1;
      const sshSessionId = Math.random().toString(36).slice(2, 9);
      const shState = { cwd: '/Home', history: [] }, me = (window.HalcyonAccount?.info?.().login || 'guest').split('@')[0].toLowerCase(), here = () => shState.cwd === '/Home' ? '~' : shState.cwd.replace(/^\/Home/, '~');
      let sshAuthPending = null;
      let sshSession = null;

      container.innerHTML = `
        <div class="tx">
          <div class="tx-bar"><span class="term-dot"></span><span class="term-status-lbl"></span><span class="term-pty-badge" hidden>Interactive</span><span class="cx-gap"></span>
            <button type="button" class="wos-btn t-ssh-key-btn" hidden>Use key</button><button type="button" class="wos-btn t-ssh-paste-btn" hidden>Paste key</button><button type="button" class="wos-btn t-ssh-disc-btn" hidden>Disconnect</button><button type="button" class="wos-btn t-reconn-btn" hidden>Reconnect</button>
            <button type="button" class="ib t-less" title="Smaller text" aria-label="Smaller text">A\u2212</button><button type="button" class="ib t-plus" title="Bigger text" aria-label="Bigger text">A+</button><button type="button" class="ib t-copy" title="Copy everything" aria-label="Copy everything">${window.HalcyonIcons.ui('copy')}</button><button type="button" class="ib t-clear-btn" title="Clear (Ctrl L)" aria-label="Clear">${window.HalcyonIcons.ui('trash')}</button>
            <input type="file" class="t-ssh-key-file" hidden></div>
          <div class="term-pty-wrap" tabindex="0" hidden><pre class="term-pty-screen" aria-label="Interactive Linux terminal"></pre></div>
          <div class="tx-scroll"><div class="term-output"></div>
            <div class="term-input-row"><span class="term-prompt"></span><div class="tx-field"><span class="tx-hint" aria-hidden="true"></span><input type="text" class="term-input" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Command"></div></div></div>
          <div class="tx-keys">${['help', 'ls', 'neofetch', 'apps', 'theme'].map(k => `<button type="button">${k}</button>`).join('')}</div>
        </div>
      `;

      const dotEl = container.querySelector('.term-dot');
      const statusLbl = container.querySelector('.term-status-lbl');
      const ptyBadge = container.querySelector('.term-pty-badge');
      const sshKeyBtn = container.querySelector('.t-ssh-key-btn');
      const sshPasteBtn = container.querySelector('.t-ssh-paste-btn');
      const sshDiscBtn = container.querySelector('.t-ssh-disc-btn');
      const sshKeyFile = container.querySelector('.t-ssh-key-file');
      const reconnBtn = container.querySelector('.t-reconn-btn');
      const clearBtn = container.querySelector('.t-clear-btn');
      const ptyWrap = container.querySelector('.term-pty-wrap');
      const ptyScreenEl = container.querySelector('.term-pty-screen');
      const outEl = container.querySelector('.term-output');
      const inputRow = container.querySelector('.term-input-row');
      const promptEl = container.querySelector('.term-prompt');
      const inputEl = container.querySelector('.term-input');

      const shQuote = s => "'" + String(s ?? '').replace(/'/g, "'\\''") + "'";

      const sendPty = (data) => {
        if (ws && ws.readyState === WebSocket.OPEN && data) {
          ws.send(JSON.stringify({ type: 'in', data }));
        }
      };

      const ptyScreen = new HalcyonPtyScreen(
        ptyScreenEl,
        sendPty,
        title => { if (title && ptyMode) win.setTitle(`Terminal — ${title}`); }
      );

      function measureGrid() {
        const rect = ptyWrap.hidden ? container.getBoundingClientRect() : ptyWrap.getBoundingClientRect();
        const w = rect.width || 0;
        const h = ptyWrap.hidden ? Math.max(0, (rect.height || 0) - 38) : (rect.height || 0);
        if (!w || !h) return { cols: 96, rows: 28 };
        const cols = Math.max(40, Math.min(220, Math.floor((w - 20) / 7.55)));
        const rows = Math.max(12, Math.min(72, Math.floor((h - 16) / 18)));
        return { cols, rows };
      }

      function syncPtySize() {
        if (!ptyMode) return;
        const { cols, rows } = measureGrid();
        if (ptyScreen.resize(cols, rows) && ws && ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'resize', cols, rows }));
        }
      }

      const ro = new ResizeObserver(() => {
        if (ptyMode) syncPtySize();
      });
      ro.observe(container);

      function setPtyMode(on) {
        container.querySelector('.tx-scroll').hidden = on;
        ptyMode = !!on;
        ptyWrap.hidden = !ptyMode;
        ptyBadge.hidden = !ptyMode;
        outEl.hidden = ptyMode;
        inputRow.hidden = ptyMode;
        if (ptyMode) {
          sshKeyBtn.hidden = true;
          sshPasteBtn.hidden = true;
          sshDiscBtn.hidden = true;
          statusLbl.textContent = 'Linux';
          syncPtySize();
          setTimeout(() => ptyWrap.focus(), 20);
        }
      }

      ptyWrap.addEventListener('keydown', e => {
        if (!ptyMode) return;
        if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
          const sel = window.getSelection()?.toString();
          if (sel) navigator.clipboard?.writeText(sel).catch(() => { });
          e.preventDefault();
          return;
        }
        const seq = ptyScreen.keyToSeq(e);
        if (seq === null) return;
        if (seq) {
          e.preventDefault();
          sendPty(seq);
        }
      });

      ptyWrap.addEventListener('paste', e => {
        if (!ptyMode) return;
        const text = e.clipboardData?.getData('text');
        if (text) {
          e.preventDefault();
          sendPty(text.replace(/\r?\n/g, '\r'));
        }
      });

      ptyWrap.addEventListener('wheel', e => {
        if (!ptyMode) return;
        const lines = Math.round(e.deltaY / 28);
        if (lines) {
          ptyScreen.scrollBy(-lines);
          e.preventDefault();
        }
      }, { passive: false });

      let promptText = '';
      const parts = t => { const m = /^([^@\s]+)@([^:\s]+):(.*)\$$/.exec(t); if (!m) { const n = document.createElement('span'); n.textContent = t; return [n]; } return [['u', m[1]], ['h', '@' + m[2]], ['d', m[3]], ['s', '\u276f']].map(([c, x]) => { const n = document.createElement('span'); n.className = c; n.textContent = x; return n; }); };
      const setPrompt = t => { promptText = t; promptEl.replaceChildren(...parts(t)); };
      function echo(text) { const d = document.createElement('div'); d.className = 'term-line cmd'; const p = document.createElement('span'); p.className = 'term-prompt'; p.append(...parts(promptText)); d.append(p, document.createTextNode(text)); outEl.appendChild(d); down(); }
      const scroller = container.querySelector('.tx-scroll'), down = () => { scroller.scrollTop = scroller.scrollHeight; };
      function updatePrompt() {
        if (ptyMode) return;
        if (sshAuthPending) {
          setPrompt(`${sshAuthPending.target}'s password:`);
          inputEl.type = 'password';
          inputEl.placeholder = 'Enter password (or click Use Key / Paste Key, Esc to cancel)';
          sshKeyBtn.hidden = false;
          sshPasteBtn.hidden = false;
          sshDiscBtn.hidden = true;
          return;
        }
        inputEl.type = 'text';
        inputEl.placeholder = '';
        sshKeyBtn.hidden = true;
        sshPasteBtn.hidden = true;
        sshDiscBtn.hidden = !sshSession;
        if (sshSession && !sshSession.connecting) {
          const shortR = !sshSession.cwd || sshSession.cwd === '/root' || sshSession.cwd === '~' ? '~' : sshSession.cwd;
          setPrompt(`${sshSession.user || 'root'}@${sshSession.host}:${shortR}$`);
          statusLbl.textContent = `SSH · ${sshSession.target}${sshSession.port && sshSession.port !== '22' ? ':' + sshSession.port : ''}`;
          return;
        }
        const shortDir = currentDir === '/root' || currentDir === '~' ? '~' : currentDir;
        setPrompt(connected ? `root@halcyon:${shortDir}$` : `${me}@halcyon:${here()}$`);
        if (connected) statusLbl.textContent = 'Linux';
      }

      function print(text, cls = 'out') {
        const div = document.createElement('div');
        div.className = 'term-line ' + cls;
        div.textContent = text;
        outEl.appendChild(div);
        down();
      }

      function setConnUi(state, msg = '') {
        connected = state === 'live';
        dotEl.className = 'term-dot' + (state === 'live' ? ' live' : state === 'err' ? ' err' : '');
        statusLbl.textContent = msg || (connected ? (ptyMode ? 'Linux' : 'Linux') : state === 'connecting' ? 'Connecting…' : 'Offline (local fallback)');
        reconnBtn.hidden = connected || state === 'connecting';
        updatePrompt();
      }

      function parseSshCommand(raw) {
        const toks = String(raw || '').match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g) || [];
        if (!toks.length || toks[0].toLowerCase() !== 'ssh') return null;
        if (toks.some(t => /^-(?:V|h|-help)$/.test(t))) return null;
        let port = '22';
        let identityFile = '';
        let userFlag = '';
        let target = '';
        const extraArgs = [];
        const remoteParts = [];
        const takeArgFlags = new Set(['-b', '-c', '-D', '-E', '-e', '-F', '-I', '-J', '-L', '-m', '-O', '-o', '-Q', '-R', '-S', '-W', '-w']);
        for (let i = 1; i < toks.length; i++) {
          const t = toks[i];
          if (!target) {
            if (t === '-p' && toks[i + 1]) { port = toks[++i].replace(/^["']|["']$/g, ''); continue; }
            if (/^-p\d+$/.test(t)) { port = t.slice(2); continue; }
            if (t === '-i' && toks[i + 1]) { identityFile = toks[++i].replace(/^["']|["']$/g, ''); continue; }
            if (t === '-l' && toks[i + 1]) { userFlag = toks[++i].replace(/^["']|["']$/g, ''); continue; }
            if (takeArgFlags.has(t) && toks[i + 1]) { extraArgs.push(t, toks[++i]); continue; }
            if (t.startsWith('-')) { extraArgs.push(t); continue; }
            target = t.replace(/^["']|["']$/g, '');
          } else {
            if (!remoteParts.length && t === '-p' && toks[i + 1]) { port = toks[++i].replace(/^["']|["']$/g, ''); continue; }
            if (!remoteParts.length && /^-p\d+$/.test(t)) { port = t.slice(2); continue; }
            if (!remoteParts.length && t === '-i' && toks[i + 1]) { identityFile = toks[++i].replace(/^["']|["']$/g, ''); continue; }
            if (!remoteParts.length && t.startsWith('-')) {
              extraArgs.push(t);
              if (takeArgFlags.has(t) && toks[i + 1]) extraArgs.push(toks[++i]);
              continue;
            }
            remoteParts.push(t);
          }
        }
        if (!target) return null;
        let user = userFlag, host = target;
        if (target.includes('@')) {
          const at = target.lastIndexOf('@');
          user = target.slice(0, at);
          host = target.slice(at + 1);
        } else {
          user = user || 'root';
          target = `${user}@${host}`;
        }
        return { target, user, host, port, identityFile, extraArgs, remoteCmd: remoteParts.join(' ') };
      }

      function buildSshBaseArgs(s) {
        const parts = [
          '-T',
          '-o StrictHostKeyChecking=accept-new',
          '-o ConnectTimeout=10',
          '-o ServerAliveInterval=30',
          '-o ControlMaster=auto',
          `-o ControlPath=${shQuote(s.muxPath)}`,
          '-o ControlPersist=10m'
        ];
        if (s.port && s.port !== '22') parts.push('-p ' + shQuote(s.port));
        if (s.keyPath) {
          parts.push('-i ' + shQuote(s.keyPath), '-o IdentitiesOnly=yes', '-o BatchMode=yes');
        } else if (s.pass !== null && s.pass !== undefined) {
          parts.push('-o PubkeyAuthentication=no', '-o PreferredAuthentications=password,keyboard-interactive');
        }
        if (s.extraArgs?.length) parts.push(s.extraArgs.join(' '));
        parts.push(shQuote(s.target));
        return parts.join(' ');
      }

      function buildSshExec(s, remoteShellCmd) {
        const ensureBins = '(command -v ssh >/dev/null 2>&1 && command -v sshpass >/dev/null 2>&1) || (DEBIAN_FRONTEND=noninteractive apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq openssh-client sshpass >/dev/null)';
        const base = `ssh ${buildSshBaseArgs(s)} ${shQuote(remoteShellCmd)}`;
        const run = (!s.keyPath && s.pass !== null && s.pass !== undefined)
          ? `SSHPASS=${shQuote(s.pass)} sshpass -e ${base}`
          : base;
        return `(${ensureBins}) && ${run}`;
      }

      function closeSshSession(silent = false) {
        const s = sshSession;
        sshSession = null;
        sshAuthPending = null;
        if (s && connected && !ptyMode && ws && ws.readyState === WebSocket.OPEN) {
          const cleanupParts = [];
          if (s.muxPath) cleanupParts.push(`ssh -O exit -o ControlPath=${shQuote(s.muxPath)} ${shQuote(s.target)} 2>/dev/null || true`);
          if (s.tempKey) cleanupParts.push(`rm -f ${shQuote(s.keyPath)}`);
          if (cleanupParts.length) {
            try { ws.send(cleanupParts.join('; ')); } catch { }
          }
        }
        if (!silent && s) print(`Connection to ${s.host} closed.`, 'dim');
        updatePrompt();
      }

      function startSshWithCreds(pending, { pass = null, keyContent = '', keyPath = '' }) {
        sshAuthPending = null;
        if (!connected || !ws || ws.readyState !== WebSocket.OPEN) {
          print('SSH requires active Linux shell connection.', 'err');
          updatePrompt();
          return;
        }
        const muxPath = `/tmp/halcyon-mux-${sshSessionId}-${Date.now().toString(36)}`;
        const useTempKey = !!keyContent;
        const resolvedKeyPath = useTempKey ? `/tmp/halcyon-key-${sshSessionId}.pem` : (keyPath || pending.identityFile || '');
        const sess = {
          target: pending.target, user: pending.user, host: pending.host, port: pending.port,
          extraArgs: pending.extraArgs, muxPath, keyPath: resolvedKeyPath, tempKey: useTempKey,
          pass: resolvedKeyPath ? null : pass, cwd: '~', connecting: !pending.remoteCmd
        };

        let prepCmd = '';
        if (useTempKey) {
          const b64 = btoa(unescape(encodeURIComponent(keyContent.replace(/\r\n/g, '\n').trim() + '\n')));
          prepCmd = `printf '%s' ${shQuote(b64)} | base64 -d > ${shQuote(resolvedKeyPath)} && chmod 600 ${shQuote(resolvedKeyPath)} && `;
        }

        if (pending.remoteCmd) {
          print(`Running remote command on ${pending.target}…`, 'dim');
          const full = prepCmd + buildSshExec(sess, pending.remoteCmd) + (useTempKey ? `; rm -f ${shQuote(resolvedKeyPath)}` : '');
          ws.send(full);
          updatePrompt();
          return;
        }

        sshSession = sess;
        print(`Authenticating to ${pending.target}${pending.port !== '22' ? ':' + pending.port : ''}…`, 'dim');
        updatePrompt();
        const probe = 'printf "__HALCYON_SSH_OK__:%s\\n" "$(pwd)"';
        ws.send(prepCmd + buildSshExec(sess, probe) + ' || printf "__HALCYON_SSH_FAIL__\\n"');
      }

      function runRemoteSshCommand(rawCmd) {
        if (!sshSession || !connected || !ws || ws.readyState !== WebSocket.OPEN) return;
        const trimmed = rawCmd.trim();
        if (trimmed === 'exit' || trimmed === 'logout') {
          closeSshSession(false);
          return;
        }
        const cdPrefix = sshSession.cwd && sshSession.cwd !== '~' ? `cd ${shQuote(sshSession.cwd)} 2>/dev/null; ` : '';
        const remoteScript = `${cdPrefix}${rawCmd}; __rc=$?; printf '\\n__HALCYON_SSH_CWD__:%s\\n' "$(pwd)"; exit $__rc`;
        ws.send(buildSshExec(sshSession, remoteScript));
      }

      sshKeyBtn.addEventListener('click', () => { if (sshAuthPending) sshKeyFile.click(); });
      sshKeyFile.addEventListener('change', () => {
        const f = sshKeyFile.files?.[0];
        sshKeyFile.value = '';
        if (!f || !sshAuthPending) return;
        const rd = new FileReader();
        rd.onload = () => {
          const text = String(rd.result || '');
          if (!text.trim()) return print('Selected key file is empty.', 'err');
          startSshWithCreds(sshAuthPending, { keyContent: text });
        };
        rd.readAsText(f);
      });
      sshPasteBtn.addEventListener('click', async () => {
        if (!sshAuthPending) return;
        const pasted = await window.HalcyonDialog.prompt({ title: 'SSH Key', message: 'Paste an SSH private key (PEM / OpenSSH) or a key path on the container (e.g. ~/.ssh/id_ed25519).', multiline: true, okText: 'Use Key' });
        if (!pasted || !pasted.trim()) return;
        const clean = pasted.trim();
        if (clean.includes('PRIVATE KEY')) startSshWithCreds(sshAuthPending, { keyContent: clean });
        else startSshWithCreds(sshAuthPending, { keyPath: clean });
      });
      sshDiscBtn.addEventListener('click', () => closeSshSession(false));

      function disconnect() {
        clearTimeout(reconnectTimer);
        sshSession = null;
        sshAuthPending = null;
        if (ws) {
          try { ws.onclose = null; ws.onerror = null; ws.close(); } catch { }
          ws = null;
        }
        setConnUi('idle');
      }

      function connectAuto() {
        if (closedByUser) return;
        disconnect();
        setConnUi('connecting', 'Connecting…');

        const baseWs = window.HalcyonLinux?.getWsUrl?.() || TERMINAL_WS_URL;
        if (!baseWs) {
          setConnUi('idle', 'Halcyon Shell'); reconnBtn.hidden = true;
          return;
        }
        const tok = (window.HalcyonState?.get?.('terminalToken') || '').trim();
        const { cols, rows } = measureGrid();
        let wsUrl = baseWs;
        try {
          const u = new URL(baseWs);
          u.searchParams.set('cols', String(cols));
          u.searchParams.set('rows', String(rows));
          if (tok) u.searchParams.set('token', tok);
          wsUrl = u.toString();
        } catch { }

        try {
          ws = new WebSocket(wsUrl);
        } catch {
          setConnUi('err', 'Offline (local fallback)');
          return;
        }

        let gotFirstMsg = false;
        let cwdProbeTimer = 0;

        ws.onopen = () => {
          setConnUi('live', 'Linux');

          cwdProbeTimer = setTimeout(() => {
            if (!ptyMode && !gotFirstMsg && ws && ws.readyState === WebSocket.OPEN) {
              print('Connected to Linux shell.', 'dim');
              try { ws.send('__cwd__'); } catch { }
              inputEl.focus();
            }
          }, 320);
        };

        ws.onmessage = e => {
          gotFirstMsg = true;
          clearTimeout(cwdProbeTimer);
          const raw = typeof e.data === 'string' ? e.data : '';

          const handleOutputText = (chunk) => {
            let text = String(chunk || '');
            if (text.includes('__HALCYON_SSH_OK__:')) {
              text = text.replace(/__HALCYON_SSH_OK__:([^\r\n]*)\r?\n?/g, (_, p) => {
                if (sshSession) {
                  sshSession.connecting = false;
                  sshSession.cwd = (p || '~').trim();
                  print(`Connected to ${sshSession.target} (type "exit" to disconnect).`, 'ok');
                  updatePrompt();
                }
                return '';
              });
            }
            if (text.includes('__HALCYON_SSH_FAIL__')) {
              text = text.replace(/__HALCYON_SSH_FAIL__\r?\n?/g, '');
              if (sshSession) {
                const failedTarget = sshSession.target;
                closeSshSession(true);
                print(`SSH authentication to ${failedTarget} failed. Try again with the correct password or key.`, 'err');
              }
            }
            if (text.includes('__HALCYON_SSH_CWD__:')) {
              text = text.replace(/\r?\n?__HALCYON_SSH_CWD__:([^\r\n]*)\r?\n?/g, (_, p) => {
                if (sshSession) {
                  sshSession.cwd = (p || '~').trim();
                  updatePrompt();
                }
                return '';
              });
            }
            if (text) appendAnsi(outEl, text);
          };

          try {
            const msg = JSON.parse(raw);
            if (msg.type === 'pty-ready') {
              setPtyMode(true);
              setConnUi('live', 'Linux');
              if (msg.cols && msg.rows) ptyScreen.resize(msg.cols, msg.rows);
              syncPtySize();
              return;
            }
            if (msg.type === 'out') {
              if (!ptyMode) setPtyMode(true);
              ptyScreen.write(msg.data || '');
              return;
            }
            if (msg.type === 'output') {
              if (ptyMode) setPtyMode(false);
              handleOutputText(msg.data);
            } else if (msg.type === 'cwd' && typeof msg.data === 'string') {
              currentDir = msg.data || '~';
              updatePrompt();
            } else if (msg.type === 'ready') {
              if (msg.message) print(msg.message, 'dim');
            } else if (msg.type === 'error') {
              if (ptyMode) ptyScreen.write(`\r\n\x1b[31m${msg.data || msg.message || 'Error'}\x1b[0m\r\n`);
              else print(msg.data || msg.message || 'Error', 'err');
            } else if (msg.type === 'exit') {
              if (ptyMode) ptyScreen.write(`\r\n\x1b[90m[process exited: ${msg.code}]\x1b[0m\r\n`);
              else print(`[process exited: ${msg.code}]`, 'dim');
            } else if (typeof msg.data === 'string') {
              handleOutputText(msg.data);
            }
          } catch {
            if (raw) {
              if (ptyMode) ptyScreen.write(raw);
              else handleOutputText(raw);
            }
          }
        };

        ws.onerror = () => {
          clearTimeout(cwdProbeTimer);
          setConnUi('err', 'Offline (local fallback)');
        };
        ws.onclose = () => {
          clearTimeout(cwdProbeTimer);
          ws = null;
          if (!closedByUser) {
            setConnUi('idle', 'Reconnecting…');
            reconnectTimer = setTimeout(connectAuto, 3000);
          }
        };
      }

      function runLocal(raw) {
        const line = raw.trim();
        echo(raw);
        if (!line) return;
        const parts = line.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
        const cmd = (parts[0] || '').toLowerCase();
        const args = parts.slice(1).map(a => a.replace(/^"|"$/g, ''));

        switch (cmd) {
          case 'help':
            if (window.HalcyonSh?.help) appendAnsi(outEl, window.HalcyonSh.help()); else print('help, neofetch, open <app>, date, uptime, whoami, calc, lock, clear, exit', 'out'); down();
            break;
          case 'ssh':
            print('ssh: waiting for Linux shell connection (openssh-client ready once connected).', 'dim');
            break;
          case 'clear': outEl.innerHTML = ''; break;
          case 'whoami': print(me, 'out'); break;
          case 'date': print(new Date().toString(), 'out'); break;
          case 'uptime': print('up ' + window.HalcyonState.uptimeString(), 'out'); break;
          case 'neofetch': {
            const st = window.HalcyonState.get();
            appendAnsi(outEl, window.HalcyonASCII.neofetch({
              uptime: window.HalcyonState.uptimeString(),
              windows: window.HalcyonWM.getWindows().length,
              wallpaper: st.wallpaper,
              clockFont: st.clockFont,
              user: me
            }));
            break;
          }
          case 'open': {
            const target = (args[0] || '').toLowerCase();
            if (!target) print(window.HalcyonWM.getApps().map(a => a.id).join('  '), 'out');
            else if (window.HalcyonWM.getApp(target)) window.HalcyonWM.open(target);
            else print('not found: ' + target, 'err');
            break;
          }
          case 'calc': {
            const expr = args.join(' ');
            if (!expr || !/^[0-9+\-*/().%\s^]+$/.test(expr)) return print('invalid expression', 'err');
            try { print(String(Function('"use strict"; return (' + expr.replace(/\^/g, '**') + ')')()), 'ok'); }
            catch { print('syntax error', 'err'); }
            break;
          }
          case 'lock': window.HalcyonState.emit('os:lock'); break;
          case 'exit': window.HalcyonWM.close(win.id); break;
          default:
            if (!window.HalcyonSh?.run(cmd, args, raw, { print, color: t => { appendAnsi(outEl, t); down(); }, me, setPrompt, out: outEl, st: shState })) print(`sh: ${cmd}: command not found. Type help for the list.`, 'err');
        }
      }

      reconnBtn.addEventListener('click', connectAuto);
      clearBtn.addEventListener('click', () => {
        if (ptyMode) { ptyScreen.clearAll(); sendPty('\x0c'); ptyWrap.focus(); }
        else { outEl.innerHTML = ''; inputEl.focus(); }
      });

      function normalizeLinuxCommand(raw) {
        let cmd = String(raw || '').trim();
        if (/^sudo(?:\s|$)/i.test(cmd)) {
          cmd = cmd.replace(/^sudo\b\s*/i, '');
          while (/^-(?:[EHSkKnvbi]|u\s+\S+)\s*/.test(cmd)) {
            cmd = cmd.replace(/^-(?:[EHSkKnvbi]|u\s+\S+)\s*/, '');
          }
          cmd = cmd.replace(/^--\s*/, '').trim();
          if (!cmd || cmd === 'su' || cmd === 'bash' || cmd === 'sh') {
            return { localMsg: 'Already running as root (uid=0).' };
          }
        }
        if (/^(?:apt|apt-get)\s+install\b/i.test(cmd)) {
          const rawPkgs = cmd.replace(/^(?:apt|apt-get)\s+install\s+/i, '').replace(/(?:^|\s)(?:-y|--yes|--assume-yes)\b/g, '').trim();
          if (!/\s(?:-y|--yes|--assume-yes)\b/.test(cmd)) cmd = `DEBIAN_FRONTEND=noninteractive apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y ${rawPkgs}`;
        } else if (/^(?:apt|apt-get)\s+(?:upgrade|dist-upgrade|full-upgrade|remove|purge|autoremove)\b/i.test(cmd) && !/\s(?:-y|--yes)\b/.test(cmd)) {
          cmd = `DEBIAN_FRONTEND=noninteractive ${cmd} -y`;
        }
        if (/^(?:ssh|scp|sftp|ssh-keygen|sshpass)\b/i.test(cmd)) {
          let sshCmd = cmd;
          if (/^ssh\s+\S/i.test(sshCmd) && !/StrictHostKeyChecking/i.test(sshCmd) && !/^\s*ssh\s+-[Vh]\b/.test(sshCmd)) {
            sshCmd = sshCmd.replace(/^ssh\s+/i, 'ssh -o StrictHostKeyChecking=accept-new -o ConnectTimeout=10 ');
          } else if (/^(?:scp|sftp)\s+\S/i.test(sshCmd) && !/StrictHostKeyChecking/i.test(sshCmd)) {
            sshCmd = sshCmd.replace(/^(scp|sftp)\s+/i, '$1 -o StrictHostKeyChecking=accept-new ');
          }
          cmd = `(command -v ssh >/dev/null 2>&1 || (DEBIAN_FRONTEND=noninteractive apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq openssh-client sshpass >/dev/null)) && ${sshCmd}`;
        }
        return { cmd };
      }

      const hintEl = container.querySelector('.tx-hint'), CMDS = 'ls cd pwd cat tree mkdir touch rm mv cp echo open apps theme wallpaper clock lock neofetch task timer calc date uptime whoami history clear exit help'.split(' ');
      function options(v) {
        const m = /(\S*)$/.exec(v)[1], first = !/\s/.test(v.trimStart()), cmd = v.trim().split(/\s+/)[0]; let list = [];
        if (first) list = CMDS; else if (cmd === 'open') list = window.HalcyonWM.getApps().map(a => a.id); else if (cmd === 'theme') list = window.HalcyonState.THEMES.map(t => t.id); else if (cmd === 'wallpaper') list = window.HalcyonState.WALLPAPERS.map(w => w.id);
        else if (/^(ls|cd|cat|tree|rm|mv|cp|touch)$/.test(cmd)) { const cut = m.lastIndexOf('/') + 1, dir = m.slice(0, cut), o = []; ((dir.startsWith('~') ? '/Home' + dir.slice(1) : dir.startsWith('/') ? dir : shState.cwd + '/' + dir)).split('/').forEach(k => { if (k === '..') o.pop(); else if (k && k !== '.') o.push(k); }); const base = '/' + o.join('/'), fs = window.HalcyonFS.load(); list = Object.keys(fs).filter(k => k.startsWith(base === '/' ? '/' : base + '/') && !k.slice(base === '/' ? 1 : base.length + 1).includes('/')).filter(k => cmd !== 'cd' || fs[k].type === 'dir').map(k => dir + k.split('/').pop() + (fs[k].type === 'dir' ? '/' : '')); }
        return [m, m || !first ? list.filter(x => x.toLowerCase().startsWith(m.toLowerCase()) && x !== m) : []];
      }
      function hint() { const v = inputEl.value, local = !connected && !sshAuthPending && inputEl.selectionStart === v.length; if (!local || !v) { hintEl.textContent = ''; return; } const [m, l] = options(v); hintEl.innerHTML = ''; if (l[0] && !/\s/.test(l[0])) { const a = document.createElement('i'), b = document.createElement('span'); a.textContent = v; b.textContent = l[0].slice(m.length); hintEl.append(a, b); } }
      inputEl.addEventListener('input', hint); inputEl.addEventListener('blur', () => { hintEl.textContent = ''; });
      inputEl.addEventListener('keydown', e => {
        if (!connected && !sshAuthPending && (e.key === 'Tab' || (e.key === 'ArrowRight' && hintEl.textContent && inputEl.selectionStart === inputEl.value.length))) {
          e.preventDefault(); const [m, l] = options(inputEl.value); if (!l.length) return; let same = l[0]; for (const x of l) while (!x.toLowerCase().startsWith(same.toLowerCase())) same = same.slice(0, -1);
          const put = e.key === 'ArrowRight' || l.length === 1 ? l[0] : same; if (put.length > m.length) inputEl.value = inputEl.value.slice(0, inputEl.value.length - m.length) + put + (l.length === 1 && !put.endsWith('/') ? ' ' : ''); else { echo(inputEl.value); print(l.slice(0, 60).join('   '), 'dim'); } hint(); return;
        }
        if (e.key === 'Enter') hintEl.textContent = '';
        if (e.key === 'Escape' && sshAuthPending) {
          e.preventDefault(); sshAuthPending = null; inputEl.value = '';
          print('SSH login cancelled.', 'dim'); updatePrompt(); return;
        }
        if (e.ctrlKey && e.key.toLowerCase() === 'c' && sshAuthPending) {
          e.preventDefault(); sshAuthPending = null; inputEl.value = '';
          print('^C', 'dim'); updatePrompt(); return;
        }
        if (e.ctrlKey && e.key.toLowerCase() === 'l') {
          e.preventDefault(); outEl.innerHTML = ''; return;
        }
        if (e.key === 'Enter') {
          const val = inputEl.value;
          inputEl.value = '';

          if (sshAuthPending) {
            const pending = sshAuthPending;
            if (val.includes('PRIVATE KEY')) startSshWithCreds(pending, { keyContent: val });
            else startSshWithCreds(pending, { pass: val });
            return;
          }

          const trimmed = val.trim();
          if (trimmed) { history.push(val); histIdx = history.length; }
          if (trimmed === 'clear') { outEl.innerHTML = ''; return; }

          if (sshSession && !sshSession.connecting) {
            echo(val);
            if (trimmed) runRemoteSshCommand(trimmed);
            return;
          }

          if (trimmed === 'exit') { window.HalcyonWM.close(win.id); return; }
          if (/^(?:sudo\s+)?neofetch(?:\s|$)/i.test(trimmed)) {
            echo(val);
            const st = window.HalcyonState.get();
            appendAnsi(outEl, window.HalcyonASCII.neofetch({
              uptime: window.HalcyonState.uptimeString(),
              windows: window.HalcyonWM.getWindows().length,
              wallpaper: st.wallpaper,
              clockFont: st.clockFont,
              user: connected ? 'root' : 'guest'
            }));
            return;
          }

          if (connected && ws && ws.readyState === WebSocket.OPEN) {
            const parsedSsh = parseSshCommand(trimmed);
            if (parsedSsh) {
              echo(val);
              if (parsedSsh.identityFile) {
                startSshWithCreds(parsedSsh, { keyPath: parsedSsh.identityFile });
              } else {
                sshAuthPending = parsedSsh;
                print(`SSH → ${parsedSsh.target}${parsedSsh.port !== '22' ? ':' + parsedSsh.port : ''} — enter password below, or click Use Key / Paste Key (Esc to cancel).`, 'dim');
                updatePrompt();
                inputEl.focus();
              }
              return;
            }
            echo(val);
            if (trimmed) {
              const norm = normalizeLinuxCommand(trimmed);
              if (norm.localMsg) print(norm.localMsg, 'dim');
              else ws.send(norm.cmd);
            }
          } else {
            runLocal(val);
          }
        } else if (e.key === 'ArrowUp' && !sshAuthPending) {
          e.preventDefault();
          if (histIdx > 0) inputEl.value = history[--histIdx] || '';
        } else if (e.key === 'ArrowDown' && !sshAuthPending) {
          e.preventDefault();
          if (histIdx < history.length - 1) inputEl.value = history[++histIdx] || '';
          else { histIdx = history.length; inputEl.value = ''; }
        }
      });

      container.addEventListener('click', e => {
        if (e.target.closest('input,button') || window.getSelection().toString()) return;
        if (ptyMode) ptyWrap.focus();
        else inputEl.focus();
      });

      let size = 13; try { size = +localStorage.getItem('hal.term.size') || 13; } catch { } const setSize = n => { size = Math.max(10, Math.min(22, n)); container.querySelector('.tx').style.setProperty('--ts', size + 'px'); try { localStorage.setItem('hal.term.size', size); } catch { } }; setSize(size);
      container.querySelector('.t-less').onclick = () => setSize(size - 1); container.querySelector('.t-plus').onclick = () => setSize(size + 1);
      container.querySelector('.t-copy').onclick = () => navigator.clipboard?.writeText(ptyMode ? ptyScreenEl.textContent : outEl.innerText).then(() => window.HalcyonState.toast('Copied')).catch(() => { });
      container.querySelectorAll('.tx-keys button').forEach(b => { b.onclick = () => { if (ptyMode) return sendPty(b.textContent + '\r'); inputEl.value = b.textContent; inputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); inputEl.focus(); }; });
      connectAuto();
      if (!window.HalcyonLinux?.getWsUrl?.()) { appendAnsi(outEl, `\x1b[1m\x1b[97mHalcyon Shell\x1b[0m\n\x1b[90mType \x1b[0mhelp\x1b[90m for the commands. Tab finishes a word for you.\x1b[0m\n`); }
      setTimeout(() => { if (ptyMode) ptyWrap.focus(); else inputEl.focus(); }, 40);
      return {
        cleanup() {
          closedByUser = true;
          ro.disconnect();
          ptyScreen.destroy();
          closeSshSession(true);
          disconnect();
        }
      };
    }
  });
})();

