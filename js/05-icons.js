
window.WavedIcons = (() => {
  'use strict';

  const UI = {
    back: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4.5 7 10l5.5 5.5"/></svg>`,
    fwd: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 4.5 13 10l-5.5 5.5"/></svg>`,
    reload: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M16.5 10a6.5 6.5 0 1 1-1.9-4.6"/><path d="M16.5 3.5v3.8h-3.8"/></svg>`,
    home: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9.5 10 3.5l7 6"/><path d="M5 8.5v7.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8.5"/></svg>`,
    search: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"><circle cx="8.8" cy="8.8" r="5.3"/><path d="m13 13 3.8 3.8"/></svg>`,
    user: `<svg viewBox="0 0 20 20" fill="currentColor"><circle cx="10" cy="6.6" r="3.4"/><path d="M4.2 16.4c0-2.9 2.5-4.8 5.8-4.8s5.8 1.9 5.8 4.8c0 .6-.5 1.1-1.1 1.1H5.3c-.6 0-1.1-.5-1.1-1.1Z"/></svg>`,
    wifi: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 14.3a1.55 1.55 0 1 0 0 3.1 1.55 1.55 0 0 0 0-3.1Zm-4.1-2.5a.9.9 0 0 0 1.25.1 4.6 4.6 0 0 1 5.7 0 .9.9 0 0 0 1.15-1.38 6.4 6.4 0 0 0-8 0 .9.9 0 0 0-.1 1.28Zm-3.1-3.1a.9.9 0 0 0 1.26.08 8.9 8.9 0 0 1 11.88 0 .9.9 0 1 0 1.18-1.36 10.7 10.7 0 0 0-14.24 0 .9.9 0 0 0-.08 1.28Z"/></svg>`,
    battery: `<svg viewBox="0 0 24 16" fill="none"><rect x="1" y="2.5" width="19" height="11" rx="3" stroke="currentColor" stroke-width="1.6"/><rect x="3.2" y="4.7" width="14.6" height="6.6" rx="1.4" fill="currentColor"/><path d="M21.8 6v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
    bolt: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M11.3 2 4.5 11.2h4.7L8.4 18l7.1-9.4h-4.7L11.3 2Z"/></svg>`,
    plus: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M10 4v12M4 10h12"/></svg>`,
    sidebar: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.4"/><path d="M7.5 3.5v13"/></svg>`,
    send: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15.5v-11"/><path d="M5.5 9 10 4.5 14.5 9"/></svg>`,
    stop: `<svg viewBox="0 0 20 20" fill="currentColor"><rect x="5" y="5" width="10" height="10" rx="2.2"/></svg>`,
    copy: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M4.5 13H4a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 4 2.5h7.5A1.5 1.5 0 0 1 13 4v.5"/></svg>`,
    check: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 10.5 3.6 3.6L15.5 6.5"/></svg>`,
    trash: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 5.5h13M7.5 5.5V4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5M5.5 5.5l.8 10.5a1.4 1.4 0 0 0 1.4 1.3h4.6a1.4 1.4 0 0 0 1.4-1.3l.8-10.5"/></svg>`,
    play: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.6c0-1.1 1.2-1.8 2.2-1.2l11 6.9c.9.6.9 1.9 0 2.5l-11 6.9C8.2 20.3 7 19.6 7 18.5z"/></svg>`,
    pause: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="5.5" y="3.5" width="4.6" height="17" rx="1.4"/><rect x="13.9" y="3.5" width="4.6" height="17" rx="1.4"/></svg>`,
    prev: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M11.4 6.2c0-.9-1-1.4-1.7-.9L1.9 11.1c-.6.4-.6 1.3 0 1.8l7.8 5.8c.7.5 1.7 0 1.7-.9z"/><path d="M22.6 6.2c0-.9-1-1.4-1.7-.9l-7.8 5.8c-.6.4-.6 1.3 0 1.8l7.8 5.8c.7.5 1.7 0 1.7-.9z"/></svg>`,
    next: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12.6 6.2c0-.9 1-1.4 1.7-.9l7.8 5.8c.6.4.6 1.3 0 1.8l-7.8 5.8c-.7.5-1.7 0-1.7-.9z"/><path d="M1.4 6.2c0-.9 1-1.4 1.7-.9l7.8 5.8c.6.4.6 1.3 0 1.8l-7.8 5.8c-.7.5-1.7 0-1.7-.9z"/></svg>`,

    lyrics: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4h13A2.5 2.5 0 0 1 21 6.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.5V17h-1A2.5 2.5 0 0 1 3 14.5v-8A2.5 2.5 0 0 1 5.5 4z"/><path d="M8.6 9.2c-.5.5-.8 1.2-.8 2.1M12.4 9.2c-.5.5-.8 1.2-.8 2.1" stroke-width="2.2"/></svg>`,

    livePhoto: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="6.2" stroke-dasharray="1.2 2.4"/><circle cx="12" cy="12" r="9.3"/></svg>`,

    mini: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 4l-6 6M14 5.5V10h4.5M4 20l6-6M10 18.5V14H5.5"/></svg>`,
    expand: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 10l6-6M15.5 4H20v4.5M10 14l-6 6M8.5 20H4v-4.5"/></svg>`,
    repeat: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 11V9.5A3.5 3.5 0 0 1 7.5 6H19"/><path d="M16 3l3 3-3 3"/><path d="M20 13v1.5a3.5 3.5 0 0 1-3.5 3.5H5"/><path d="M8 21l-3-3 3-3"/></svg>`,
    shuffle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="m15 15 6 6"/><path d="m4 4 5 5"/></svg>`,
    volume: `<svg viewBox="0 0 24 24" fill="currentColor"><path d="M3.5 9.2h3.2L11.3 5c.6-.5 1.5-.1 1.5.7v12.6c0 .8-.9 1.2-1.5.7l-4.6-4.2H3.5c-.6 0-1-.4-1-1V10.2c0-.6.4-1 1-1z"/><path d="M15.8 9.3a4 4 0 0 1 0 5.4M18.4 6.8a7.6 7.6 0 0 1 0 10.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`,
    exitFullscreen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M9.500 4v5.500H4M14.500 20v-5.500H20M9.500 9.500 3.500 3.500M14.500 14.500l6 6"/></svg>`,
    puzzle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 4.6a2.1 2.1 0 1 1 4 0V6h3.4c.9 0 1.6.7 1.6 1.6V11h-1.4a2.1 2.1 0 1 0 0 4H19v3.4c0 .9-.7 1.6-1.6 1.6H14v-1.4a2.1 2.1 0 1 0-4 0V20H6.6c-.9 0-1.6-.7-1.6-1.6V15h1.4a2.1 2.1 0 1 0 0-4H5V7.6C5 6.7 5.7 6 6.6 6H10z"/></svg>`,
    split: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M12 4v16"/></svg>`,
    fullscreen: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"/></svg>`,
    upload: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M10 12.5V3.5M6.2 7.2 10 3.5l3.8 3.7M3.5 13v2.5A1.5 1.5 0 0 0 5 17h10a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>`,
    lock: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M10 2.5a3.8 3.8 0 0 0-3.8 3.8V8H5a1.8 1.8 0 0 0-1.8 1.8v6A1.8 1.8 0 0 0 5 17.6h10a1.8 1.8 0 0 0 1.8-1.8v-6A1.8 1.8 0 0 0 15 8h-1.2V6.3A3.8 3.8 0 0 0 10 2.5Zm-2 5.5V6.3a2 2 0 1 1 4 0V8H8Z"/></svg>`,
    arrowRight: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10h11M11 5.5 15.5 10 11 14.5"/></svg>`,
    image: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="3.5" width="15" height="13" rx="2.5"/><circle cx="7.2" cy="8" r="1.4" fill="currentColor" stroke="none"/><path d="m17.5 13.5-4.2-4.2-6.5 6.5"/></svg>`,
    clock: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 6v4.2l2.8 1.6"/></svg>`,
    sliders: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M3.5 6h13M3.5 10h13M3.5 14h13"/><circle cx="7" cy="6" r="1.8" fill="currentColor"/><circle cx="13" cy="10" r="1.8" fill="currentColor"/><circle cx="8.5" cy="14" r="1.8" fill="currentColor"/></svg>`,
    globe: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75"><circle cx="10" cy="10" r="7.2"/><path d="M3 10h14M10 2.8a11 11 0 0 1 0 14.4 11 11 0 0 1 0-14.4Z"/></svg>`,
    eyeOff: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round"><path d="M15 15A8.5 8.5 0 0 1 10 16.5C4.5 16.5 2 10 2 10a15 15 0 0 1 4.2-4.8M8.3 3.8A8 8 0 0 1 10 3.5c5.5 0 8 6.5 8 6.5a15 15 0 0 1-1.9 2.7M2.5 2.5l15 15"/></svg>`,
    terminal: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m4.5 6.5 4 3.5-4 3.5M10.5 13.5h5"/></svg>`,
    atom: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="10" cy="10" r="1.7" fill="currentColor" stroke="none"/><ellipse cx="10" cy="10" rx="7.6" ry="3"/><ellipse cx="10" cy="10" rx="7.6" ry="3" transform="rotate(60 10 10)"/><ellipse cx="10" cy="10" rx="7.6" ry="3" transform="rotate(120 10 10)"/></svg>`,
    info: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="10" cy="10" r="7.2"/><path d="M10 13.5v-3.8M10 6.8h.01"/></svg>`,
    ext: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 3.5h4v4M8.5 11.5l8-8M15 11v4a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 15V6.5A1.5 1.5 0 0 1 5 5h4"/></svg>`,
    file: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 2.5H5.5A1.5 1.5 0 0 0 4 4v12a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 16 16V7l-4.5-4.5Z"/><path d="M11.5 2.5V7H16"/></svg>`,
    download: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M10 3.5v9M6.2 9.2 10 13l3.8-3.8M3.5 13v2.5A1.5 1.5 0 0 0 5 17h10a1.5 1.5 0 0 0 1.5-1.5V13"/></svg>`,
    star: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="m10 2.6 2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7L10 2.6Z"/></svg>`,
    starFill: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="m10 2.4 2.3 4.7 5.2.75-3.75 3.65.9 5.15L10 14.2 5.35 16.65l.9-5.15L2.5 7.85l5.2-.75L10 2.4Z"/></svg>`,
    bookmark: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 3.5h9a1 1 0 0 1 1 1v12.2l-5.5-3.4-5.5 3.4V4.5a1 1 0 0 1 1-1Z"/></svg>`,
    bookmarkFill: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M5.5 3h9a1.5 1.5 0 0 1 1.5 1.5v12.8c0 .5-.55.8-.98.54L10 14.7l-5.02 3.14c-.43.26-.98-.04-.98-.54V4.5A1.5 1.5 0 0 1 5.5 3Z"/></svg>`,
    folder: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 5.2A1.7 1.7 0 0 1 4.5 3.5h3.8l1.8 2h5.4a1.7 1.7 0 0 1 1.7 1.7v7.6a1.7 1.7 0 0 1-1.7 1.7h-11a1.7 1.7 0 0 1-1.7-1.7V5.2Z"/></svg>`,
    folderPlus: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 5.2A1.7 1.7 0 0 1 4.5 3.5h3.8l1.8 2h5.4a1.7 1.7 0 0 1 1.7 1.7v7.6a1.7 1.7 0 0 1-1.7 1.7h-11a1.7 1.7 0 0 1-1.7-1.7V5.2Z"/><path d="M10 8.8v4.4M7.8 11h4.4"/></svg>`,
    grid: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75"><rect x="3" y="3" width="5.8" height="5.8" rx="1.4"/><rect x="11.2" y="3" width="5.8" height="5.8" rx="1.4"/><rect x="3" y="11.2" width="5.8" height="5.8" rx="1.4"/><rect x="11.2" y="11.2" width="5.8" height="5.8" rx="1.4"/></svg>`,
    list: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M7 5.5h10M7 10h10M7 14.5h10"/><circle cx="3.8" cy="5.5" r="1" fill="currentColor" stroke="none"/><circle cx="3.8" cy="10" r="1" fill="currentColor" stroke="none"/><circle cx="3.8" cy="14.5" r="1" fill="currentColor" stroke="none"/></svg>`,
    code: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m7 6-4 4 4 4M13 6l4 4-4 4M11.2 4.5l-2.4 11"/></svg>`,
    music: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 14.5V5.2l8.5-1.7v9.3"/><circle cx="5.5" cy="14.5" r="2"/><circle cx="14" cy="12.8" r="2"/></svg>`,
    video: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="10.5" height="11" rx="2"/><path d="m13 8.5 4.5-2.5v8L13 11.5"/></svg>`,
    edit: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="m13.2 3.8 3 3-8.8 8.8-3.7.7.7-3.7 8.8-8.8Z"/></svg>`,
    close: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M15 5 5 15M5 5l10 10"/></svg>`,
    moon: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M16.2 12.2A6.8 6.8 0 0 1 7.8 3.8a6.8 6.8 0 1 0 8.4 8.4Z"/></svg>`,
    bell: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M15 13.5H5c1-1.1 1.5-2.4 1.5-4.2a3.5 3.5 0 1 1 7 0c0 1.8.5 3.1 1.5 4.2Z"/><path d="M8.5 15.8a1.7 1.7 0 0 0 3 0"/></svg>`,
    volumeMute: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 9.2h3.2L11.3 5c.6-.5 1.5-.1 1.5.7v12.6c0 .8-.9 1.2-1.5.7l-4.6-4.2H3.5c-.6 0-1-.4-1-1V10.2c0-.6.4-1 1-1z" fill="currentColor" stroke="none"/><path d="m16.5 9.5 5 5M21.5 9.5l-5 5"/></svg>`,
    controlCenter: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><rect x="2.5" y="4" width="15" height="5" rx="2.5"/><circle cx="6.2" cy="6.5" r="1.4" fill="currentColor" stroke="none"/><rect x="2.5" y="11" width="15" height="5" rx="2.5"/><circle cx="13.8" cy="13.5" r="1.4" fill="currentColor" stroke="none"/></svg>`,
    pin: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 3.5 16.5 7.5 14 10l.5 3-3-1.5L7.5 15.5l-1-1 4-4L9 7.5l3-.5 2.5-2.5Z"/><path d="M7.5 12.5 3.5 16.5"/></svg>`
  };

  function batterySvg(pct = 100, charging = false) {
    const clamped = Math.max(0, Math.min(100, Math.round(pct)));
    const fillW = Math.max(1.2, (14.4 * clamped) / 100);
    const low = clamped <= 20 && !charging;
    const fillColor = charging ? '#6cd696' : (low ? '#ff6b6b' : 'currentColor');
    const bolt = charging
      ? `<path d="M11.6 3.6 7.8 8.7h2.7L9.4 12.6l3.9-5.2h-2.7l1-3.8Z" fill="#090c12" stroke="#090c12" stroke-width="0.6" stroke-linejoin="round"/>`
      : '';
    return `<svg viewBox="0 0 24 16" fill="none" style="width:20px;height:13px;display:block;">
      <rect x="1" y="2.2" width="19" height="11.6" rx="3.2" stroke="currentColor" stroke-width="1.5" opacity="0.88"/>
      <rect x="3.3" y="4.5" width="${fillW.toFixed(1)}" height="7" rx="1.4" fill="${fillColor}"/>
      <path d="M22 6.2v3.6" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
      ${bolt}
    </svg>`;
  }

  // the same drawing style as the Settings icons: thin lines, with parts softly filled in the theme colour (css: .ap). No background.
  const APPS = {
    chat: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M10.250 3.250c1 5 2.500 6.500 7.500 7.500-5 1-6.500 2.500-7.500 7.500-1-5-2.500-6.500-7.500-7.500 5-1 6.500-2.500 7.500-7.500Z"/><path d="M18.750 15.500v5.250M16.100 18.100h5.300M19 3.500v2.500M17.750 4.750h2.500"/></svg>`,
    terminal: `<svg class="ap" viewBox="0 0 24 24"><rect class="f" x="2.500" y="3.750" width="19" height="16.500" rx="4"/><path d="m7 9.250 3 2.750-3 2.750M12.750 15h4.250"/></svg>`,
    files: `<svg class="ap" viewBox="0 0 24 24"><path d="M3 9.500V6.750A2.750 2.750 0 0 1 5.750 4h3.100c.8 0 1.560.350 2.080.95L12.250 6.500h6A2.750 2.750 0 0 1 21 9.250v.5"/><path class="f" d="M4.400 9.750h15.200a2 2 0 0 1 1.970 2.330l-.9 5.500A2.750 2.750 0 0 1 17.950 20H6.050a2.750 2.750 0 0 1-2.720-2.420l-.9-5.500A2 2 0 0 1 4.400 9.750Z"/></svg>`,
    wavecode: `<svg class="ap" viewBox="0 0 24 24"><path d="m7.250 6.750-5 5.250 5 5.250M16.750 6.750l5 5.250-5 5.250"/><path class="f" d="M13.300 4.100c.8.2 1.250.95 1.050 1.700l-3.300 13.100c-.2.75-.95 1.200-1.700 1s-1.200-.95-1-1.700l3.300-13.100c.15-.75.9-1.200 1.650-1Z"/></svg>`,
    browser: `<svg class="ap" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9.500"/><path class="f" d="M12 2.500c-2.700 0-4.400 4.100-4.400 9.500s1.700 9.500 4.400 9.500 4.400-4.100 4.400-9.500S14.700 2.500 12 2.500Z"/><path d="M3.250 8.750h17.500M3.250 15.250h17.500"/></svg>`,
    games: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M7.250 5.750h9.500c3 0 4.350 2.900 4.950 6.700.5 3.200-.300 5.800-2.500 5.800-1.400 0-2.400-1-3.200-2.350-.4-.7-1-1.050-1.750-1.050h-4.500c-.75 0-1.350.350-1.750 1.050-.8 1.350-1.800 2.350-3.200 2.350-2.200 0-3-2.600-2.500-5.800.6-3.800 1.950-6.700 4.950-6.700Z"/><path d="M8.250 8.500v3.500M6.500 10.250H10M15 11.750h.01M17.250 9.250h.01" stroke-width="1.800"/></svg>`,
    music: `<svg class="ap" viewBox="0 0 24 24"><path d="M9 17.250V6.400c0-.7.5-1.300 1.180-1.440l8.250-1.700A1.470 1.470 0 0 1 20.200 4.700v10.300M9 9.750l11.200-2.350"/><ellipse class="f" cx="6.250" cy="17.500" rx="2.900" ry="2.650"/><ellipse class="f" cx="17.400" cy="15.250" rx="2.900" ry="2.650"/></svg>`,
    stage: `<svg class="ap" viewBox="0 0 24 24"><rect x="2.250" y="9" width="3" height="6" rx="1.500"/><rect class="f" x="6.500" y="5.500" width="3" height="13" rx="1.500"/><rect class="f" x="10.750" y="2.500" width="3" height="19" rx="1.500"/><rect class="f" x="15" y="6.500" width="3" height="11" rx="1.500"/><rect x="19.100" y="9.500" width="2.800" height="5" rx="1.400"/></svg>`,
    ich: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M5.500 3h9A3.250 3.250 0 0 1 17.750 6.250v4.500A3.250 3.250 0 0 1 14.500 14H9.250L6 16.750c-.5.430-1.250.100-1.250-.55V14A3.250 3.250 0 0 1 2.250 10.850v-4.600A3.250 3.250 0 0 1 5.500 3Z"/><path d="M20.200 9.600a3 3 0 0 1 1.550 2.650v3.250c0 1.350-.9 2.500-2.150 2.850v1.700c0 .630-.720.960-1.200.560L16 18.500h-3.250a3.200 3.200 0 0 1-2.300-.950M6.500 8.500h.01M10 8.500h.01M13.500 8.500h.01"/></svg>`,
    notes: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M19 10.500V6a3 3 0 0 0-3-3H7a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h3.500"/><path d="M8 7.750h7M8 11.750h4M20.300 12.950a1.850 1.850 0 0 1 0 2.600l-4.700 4.700-3.350.75.750-3.350 4.700-4.700a1.850 1.850 0 0 1 2.600 0Z"/></svg>`,
    widgets: `<svg class="ap" viewBox="0 0 24 24"><rect class="f" x="3" y="3" width="8" height="8" rx="2.500"/><rect x="13.500" y="3" width="7.500" height="5" rx="2"/><rect class="f" x="13.500" y="10.500" width="7.500" height="10.500" rx="2.500"/><rect x="3" y="13.500" width="8" height="7.500" rx="2.500"/></svg>`,
    exe: `<svg class="ap" viewBox="0 0 24 24"><rect x="2.500" y="3.750" width="19" height="16.500" rx="3.500"/><path d="M2.750 8.500h18.500M6 6.150h.01M8.500 6.150h.01"/><path class="f" d="M10 11.850v4.800c0 .6.650.950 1.150.630l3.750-2.400a.75.75 0 0 0 0-1.260l-3.750-2.400a.75.75 0 0 0-1.150.630Z"/></svg>`,
    calculator: `<svg class="ap" viewBox="0 0 24 24"><rect x="4.250" y="2.500" width="15.500" height="19" rx="3.500"/><rect class="f" x="7.500" y="5.750" width="9" height="3.750" rx="1.250"/><path d="M8.250 13.250h.01M12 13.250h.01M15.750 13.250h.01M8.250 17.500h.01M12 17.500h.01M15.750 17.500h.01" stroke-width="2.100"/></svg>`,
    tasks: `<svg class="ap" viewBox="0 0 24 24"><path d="M21 11v5.500a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4h8.500" class="f"/><path d="m8 11.250 3.500 3.500L21 5"/></svg>`,
    clock: `<svg class="ap" viewBox="0 0 24 24"><circle class="f" cx="12" cy="12" r="9.500"/><path d="M12 6.500V12l3.750 2.250"/></svg>`,
    paint: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M12 2.750c-5.300 0-9.500 4-9.500 9.250s4.150 9.250 9.250 9.250c1.350 0 2.150-.9 2.150-2.050 0-1.350-1-1.750-1-2.900 0-1.050.8-1.650 1.950-1.650h2.350c2.450 0 4.300-1.550 4.300-4.200C21.500 6.100 17.300 2.750 12 2.750Z"/><path d="M7 12h.01M9.750 7.500h.01M14.750 7h.01M17.750 10.500h.01" stroke-width="2.500"/></svg>`,
    weather: `<svg class="ap" viewBox="0 0 24 24"><path d="M7.6 12.500A4 4 0 1 1 12.900 8M9 2v1M2.250 8.750h1M4.250 4l.7.700M13.750 4l-.7.700"/><path class="f" d="M10.250 20.500h7a3.750 3.750 0 0 0 .6-7.450 5.250 5.250 0 0 0-10.100.850A3.350 3.350 0 0 0 8 20.500Z"/></svg>`,
    webapps: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M8.250 3h7.500M9 3l.5 6.250-2.900 2.900c-.75.750-.2 2.100.9 2.100h9c1.100 0 1.650-1.350.9-2.100l-2.900-2.900L15 3"/><path d="M12 14.250V21"/></svg>`,
    launcher: `<svg class="ap" viewBox="0 0 24 24"><circle class="f" cx="7" cy="7" r="3.500"/><circle cx="17" cy="7" r="3.500"/><circle cx="7" cy="17" r="3.500"/><circle class="f" cx="17" cy="17" r="3.500"/></svg>`,
    activity: `<svg class="ap" viewBox="0 0 24 24"><rect class="f" x="2.500" y="3.500" width="19" height="17" rx="4"/><path d="M5.500 12.500h2.750L10.500 7l3.250 10 2.250-4.500h2.500"/></svg>`,
    settings: `<svg class="ap" viewBox="0 0 24 24"><path d="M9.90 5.22L10.43 2.83L13.57 2.83L14.10 5.22L15.31 5.72L17.37 4.41L19.59 6.63L18.28 8.69L18.78 9.90L21.17 10.43L21.17 13.57L18.78 14.10L18.28 15.31L19.59 17.37L17.37 19.59L15.31 18.28L14.10 18.78L13.57 21.17L10.43 21.17L9.90 18.78L8.69 18.28L6.63 19.59L4.41 17.37L5.72 15.31L5.22 14.10L2.83 13.57L2.83 10.43L5.22 9.90L5.72 8.69L4.41 6.63L6.63 4.41L8.69 5.72Z"/><circle class="f" cx="12" cy="12" r="3.100"/></svg>`
  };

  function ui(name, cls = 'ui-ico') {
    return `<span class="${cls}" aria-hidden="true">${UI[name] || ''}</span>`;
  }

  function app(id) {
    return APPS[id] || APPS.terminal;
  }

  return { ui, app, batterySvg, UI, APPS };
})();

