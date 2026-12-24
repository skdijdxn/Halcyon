
window.HalcyonASCII = (() => {
  'use strict';

  const FOURMAX = {
    '0': [
      ' dP"Yb  ',
      'dP   Yb ',
      'Yb   dP ',
      ' YbodP  '
    ],
    '1': [
      '  .d ',
      '.d88 ',
      '  88 ',
      '  88 '
    ],
    '2': [
      'oP"Yb. ',
      '"\' dP\' ',
      '  dP\'  ',
      '.d8888 '
    ],
    '3': [
      '88888 ',
      '  .dP ',
      'o `Yb ',
      'YbodP '
    ],
    '4': [
      '  dP88  ',
      ' dP 88  ',
      'd888888 ',
      '    88  '
    ],
    '5': [
      '888888 ',
      '88oo." ',
      '   `8b ',
      '8888P\' '
    ],
    '6': [
      '  dP\'   ',
      '.d8\'    ',
      '8P"""Yb ',
      '`YboodP '
    ],
    '7': [
      '888888P ',
      '    dP  ',
      '   dP   ',
      '  dP    '
    ],
    '8': [
      '.dP"o. ',
      '`8b.d\' ',
      'd\'`Y8b ',
      '`bodP\' '
    ],
    '9': [
      'dP""Yb ',
      'Ybood8 ',
      '  .8P\' ',
      ' .dP\'  '
    ],
    ':': [
      '.o. ',
      '`"\' ',
      '.o. ',
      '`"\' '
    ],
    'A': [
      '   db    ',
      '  dPYb   ',
      ' dP__Yb  ',
      'dP""""Yb '
    ],
    'P': [
      '88""Yb ',
      '88__dP ',
      '88"""  ',
      '88     '
    ],
    'M': [
      '8b    d8 ',
      '88b  d88 ',
      '88YbdP88 ',
      '88 YY 88 '
    ],
    ' ': ['   ', '   ', '   ', '   ']
  };

  const SLANT = {
    '0': ['    ____ ', '   / __ \\', '  / / / /', ' / /_/ / ', ' \\____/  '],
    '1': ['    ___ ', '   <  / ', '   / /  ', '  / /   ', ' /_/    '],
    '2': ['    ___  ', '   |__ \\ ', '   __/ / ', '  / __/  ', ' /____/  '],
    '3': ['    _____', '   |__  /', '    /_ < ', '  ___/ / ', ' /____/  '],
    '4': ['   __ __ ', '  / // / ', ' / // /_ ', '/__  __/ ', '  /_/    '],
    '5': ['    _____', '   / ___/', '  / __ \\ ', '  ___/ / ', ' /____/  '],
    '6': ['    _____', '   / ___/', '  / __ \\ ', ' / /_/ / ', ' \\____/  '],
    '7': ['  ______ ', ' /___  / ', '    / /  ', '   / /   ', '  /_/    '],
    '8': ['    ____ ', '   ( __ )', '  / __  |', ' / /_/ / ', ' \\____/  '],
    '9': ['    ____ ', '   / __ \\', '  / /_/ /', '  \\__, / ', ' /____/  '],
    ':': ['    ', '  _ ', ' (_)', '  _ ', ' (_)'],
    ' ': ['  ', '  ', '  ', '  ', '  ']
  };

  const SMALL = {
    '0': [' _ ', '| |', '|_|'],
    '1': ['   ', '  |', '  |'],
    '2': [' _ ', ' _|', '|_ '],
    '3': [' _ ', ' _|', ' _|'],
    '4': ['   ', '|_|', '  |'],
    '5': [' _ ', '|_ ', ' _|'],
    '6': [' _ ', '|_ ', '|_|'],
    '7': [' _ ', '  |', '  |'],
    '8': [' _ ', '|_|', '|_|'],
    '9': [' _ ', '|_|', ' _|'],
    ':': ['   ', ' . ', ' . '],
    ' ': ['  ', '  ', '  ']
  };

  const FONTS = { '4max': FOURMAX, slant: SLANT, small: SMALL };
  const FONT_ORDER = ['4max', 'slant', 'small'];

  function renderClock(timeStr, fontKey = '4max') {
    const font = FONTS[fontKey] || FOURMAX;
    const rows = font['0'].length;
    const lines = Array.from({ length: rows }, () => '');
    const chars = String(timeStr).toUpperCase().split('');
    for (let i = 0; i < chars.length; i++) {
      const glyph = font[chars[i]] || font[' '];
      const maxW = Math.max(...glyph.map(r => r.length));
      for (let r = 0; r < rows; r++) {
        lines[r] += (i > 0 ? ' ' : '') + (glyph[r] || '').padEnd(maxW, ' ');
      }
    }
    return lines.join('\n');
  }

  function neofetch({ uptime, windows, wallpaper, clockFont, user = 'root' }) {
    const C = '\x1b[96m';
    const W = '\x1b[97m';
    const B = '\x1b[1m';
    const D = '\x1b[90m';
    const R = '\x1b[0m';

    const art = [
      `${C}                   ______      ${R}`,
      `${C}                .-'      '.    ${R}`,
      `${C}    _________.-'     ${W}o${C}     \\   ${R}`,
      `${C}    '-.__                  |   ${R}`,
      `${C}         '-.               |   ${R}`,
      `${C}            '.             |   ${R}`,
      `${C}              \\           /    ${R}`,
      `${C}               |        .'     ${R}`,
      `${C}              /      .-'       ${R}`,
      `${C}            .'   _.-'          ${R}`,
      `${C}           /__.-'              ${R}`
    ];

    const info = [
      `${B}${C}${user}${W}@${C}halcyon${R}`,
      `${D}────────────────────────────${R}`,
      `${B}${C}OS${R}: ${W}Halcyon${R}`,
      `${B}${C}Browser${R}: ${W}${/Edg\//.test(navigator.userAgent) ? 'Edge' : /Firefox/.test(navigator.userAgent) ? 'Firefox' : /Chrome/.test(navigator.userAgent) ? 'Chrome' : 'Safari'}${R}`,
      `${B}${C}Version${R}: ${W}Halcyon ${window.HalcyonShell?.VERSION || ''}${R}`,
      `${B}${C}Uptime${R}: ${W}${uptime || '00:01'}${R}`,
      `${B}${C}Shell${R}: ${W}Halcyon Shell${R}`,
      `${B}${C}DE${R}: ${W}Halcyon Glass${R}`,
      `${B}${C}CPU${R}: ${W}${navigator.hardwareConcurrency || '?'} threads${R}`,
      `${B}${C}Screen${R}: ${W}${screen.width} x ${screen.height}${R}`,
      `${B}${C}Memory${R}: ${W}${navigator.deviceMemory ? navigator.deviceMemory + ' GB or more' : 'Unknown'}${R}`,
      ``,
      `\x1b[30m███\x1b[31m███\x1b[32m███\x1b[33m███\x1b[34m███\x1b[35m███\x1b[36m███\x1b[37m███${R}`
    ];

    const rows = Math.max(art.length, info.length);
    const lines = [];
    for (let i = 0; i < rows; i++) {
      const left = art[i] || '                               ';
      const right = info[i] || '';
      lines.push(left + '  ' + right);
    }
    return lines.join('\n');
  }

  return { FONTS, FONT_ORDER, renderClock, neofetch };
})();

