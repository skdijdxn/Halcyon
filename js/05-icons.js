
window.HalcyonIcons = (() => {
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
    spark: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M8.4 2.6c.8 4.2 2.1 5.500 6.300 6.300-4.200.8-5.500 2.100-6.300 6.300-.8-4.200-2.100-5.500-6.300-6.300 4.200-.8 5.500-2.100 6.300-6.300Z"/><path d="M15.300 12.200c.4 2 1 2.600 3 3-2 .4-2.600 1-3 3-.4-2-1-2.600-3-3 2-.4 2.600-1 3-3Z"/></svg>`,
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
    pin: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7 2.800h6M8 2.800v4.700L5.200 10.700a.9.9 0 0 0 .7 1.500h8.200a.9.9 0 0 0 .7-1.500L12 7.500V2.800M10 12.200v5"/></svg>`,
    pinFill: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M6.900 2a.8.8 0 0 0 0 1.600h.3v3.600L4.600 10.200c-1 1.100-.2 2.800 1.300 2.800h3.300v4.200a.8.8 0 0 0 1.600 0V13h3.300c1.500 0 2.300-1.700 1.300-2.800l-2.600-3V3.600h.3a.8.8 0 0 0 0-1.600Z"/></svg>`,
    chevron: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m8 5.500 4.500 4.500L8 14.500"/></svg>`,
    down: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5.500 8 4.500 4.500L14.500 8"/></svg>`,
    more: `<svg viewBox="0 0 20 20" fill="currentColor"><circle cx="4.500" cy="10" r="1.500"/><circle cx="10" cy="10" r="1.500"/><circle cx="15.500" cy="10" r="1.500"/></svg>`,
    heading: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M5 4v12M15 4v12M5 10h10"/></svg>`,
    bold: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linejoin="round"><path d="M6 3.800h4.700a3 3 0 0 1 0 6H6ZM6 9.800h5.600a3.200 3.200 0 0 1 0 6.400H6Z"/></svg>`,
    italic: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.900" stroke-linecap="round"><path d="M8.500 4H15M5 16h6.500M11.800 4 8.200 16"/></svg>`,
    todo: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><rect x="2.500" y="3" width="6" height="6" rx="1.700"/><path d="m4.200 6 1.200 1.200 2-2.300M11.500 6h6M11.500 14h6"/><rect x="2.500" y="11" width="6" height="6" rx="1.700"/></svg>`,
    quote: `<svg viewBox="0 0 20 20" fill="currentColor"><path d="M8.500 5C5 6 3 8.500 3 12.200c0 1.900 1.100 3 2.700 3 1.500 0 2.600-1.100 2.600-2.600S7.300 10 5.900 10c.3-1.600 1.300-2.800 3-3.500ZM17 5c-3.500 1-5.500 3.500-5.500 7.200 0 1.900 1.100 3 2.700 3 1.500 0 2.600-1.100 2.600-2.600S15.800 10 14.400 10c.3-1.600 1.300-2.800 3-3.500Z"/></svg>`,
    link: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d="M8.300 11.700a3.200 3.200 0 0 0 4.600 0l2.800-2.800a3.250 3.250 0 0 0-4.600-4.600L10 5.400"/><path d="M11.700 8.300a3.200 3.200 0 0 0-4.600 0l-2.800 2.800a3.250 3.250 0 0 0 4.600 4.600l1.100-1.100"/></svg>`,
    sort: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.800" stroke-linecap="round" stroke-linejoin="round"><path d="M6 4v12M3 13l3 3 3-3M12 5h5M12 10h4M12 15h2.500"/></svg>`,
    dice: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.600"><rect x="3" y="3" width="14" height="14" rx="3.500"/><g fill="currentColor" stroke="none"><circle cx="7" cy="7" r="1.250"/><circle cx="13" cy="7" r="1.250"/><circle cx="10" cy="10" r="1.250"/><circle cx="7" cy="13" r="1.250"/><circle cx="13" cy="13" r="1.250"/></g></svg>`,
    phone: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"><rect x="5.500" y="2.500" width="9" height="15" rx="2.300"/><path d="M9 14.800h2"/></svg>`,
    screen: `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round"><rect x="2.500" y="3.500" width="15" height="10" rx="2"/><path d="M7.500 17h5"/></svg>`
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
    calculator: `<svg class="ap" viewBox="0 0 24 24"><rect x="4.250" y="2.500" width="15.500" height="19" rx="3.500"/><rect class="f" x="7.500" y="5.750" width="9" height="3.750" rx="1.250"/><path d="M8.250 13.250h.01M12 13.250h.01M15.750 13.250h.01M8.250 17.500h.01M12 17.500h.01M15.750 17.500h.01" stroke-width="2.100"/></svg>`,
    tasks: `<svg class="ap" viewBox="0 0 24 24"><path d="M21 11v5.500a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4h8.500" class="f"/><path d="m8 11.250 3.500 3.500L21 5"/></svg>`,
    clock: `<svg class="ap" viewBox="0 0 24 24"><circle class="f" cx="12" cy="12" r="9.500"/><path d="M12 6.500V12l3.750 2.250"/></svg>`,
    paint: `<svg class="ap" viewBox="0 0 24 24"><path class="f" d="M12 2.750c-5.300 0-9.500 4-9.500 9.250s4.150 9.250 9.250 9.250c1.350 0 2.150-.9 2.150-2.050 0-1.350-1-1.750-1-2.900 0-1.050.8-1.650 1.950-1.650h2.350c2.450 0 4.300-1.550 4.300-4.200C21.500 6.100 17.300 2.750 12 2.750Z"/><path d="M7 12h.01M9.750 7.500h.01M14.750 7h.01M17.750 10.500h.01" stroke-width="2.500"/></svg>`,
    weather: `<svg class="ap" viewBox="0 0 24 24"><path d="M7.6 12.500A4 4 0 1 1 12.900 8M9 2v1M2.250 8.750h1M4.250 4l.7.700M13.750 4l-.7.700"/><path class="f" d="M10.250 20.500h7a3.750 3.750 0 0 0 .6-7.450 5.250 5.250 0 0 0-10.100.850A3.350 3.350 0 0 0 8 20.500Z"/></svg>`,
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

  /* ---------- files and folders: outlined, softly filled in their own colour, no background. css: .fi ---------- */
  const GLYPH = {
    home: 'M20 27.500 24 24l4 3.500V32h-8Z', desktop: 'M19 24.500h10v6H19ZM22.500 33h3', documents: 'M19.500 25h9M19.500 28.500h9M19.500 32h5.500', downloads: 'M24 23.500v7M20.800 27.700 24 30.900l3.200-3.200M20 34h8', media: 'M18.500 24h11v9h-11ZM18.500 31l3.500-3.500 2.500 2.500 1.800-1.800 3.200 3.200',
    code: 'm21.500 25-3.500 3.500 3.500 3.500M26.500 25l3.500 3.500-3.500 3.500', notes: 'M20 31.800l.6-2.700 6.200-6.200 2.100 2.100-6.200 6.200ZM26 34h3', music: 'M21.500 32.500v-7.200l7-1.400v7M21.500 32.500a1.600 1.600 0 1 1-3.200 0 1.600 1.600 0 0 1 3.200 0ZM28.500 30.900a1.600 1.600 0 1 1-3.200 0 1.600 1.600 0 0 1 3.200 0Z', linux: 'm19.500 25.500 3 2.800-3 2.800M25 31.300h4', trash: ''
  };
  const TYPES = {
    html: ['#ff8f66', 'code'], htm: ['#ff8f66', 'code'], css: ['#62b0ff', 'code'], js: ['#f2cf52', 'code'], mjs: ['#f2cf52', 'code'], jsx: ['#6fd6ef', 'code'], ts: ['#5aa2ff', 'code'], tsx: ['#5aa2ff', 'code'], json: ['#c9a8ff', 'code'], py: ['#7cc8ff', 'code'], sh: ['#8fe08f', 'code'], xml: ['#ffb074', 'code'], c: ['#8fb6ff', 'code'], cpp: ['#8fb6ff', 'code'], h: ['#8fb6ff', 'code'], rs: ['#f0a37a', 'code'], go: ['#74d5e8', 'code'], java: ['#f09a7a', 'code'],
    md: ['#8fd9c3', 'text'], txt: ['#ccd4e2', 'text'], log: ['#ccd4e2', 'text'], csv: ['#8bdc9d', 'text'], yml: ['#e8a4c6', 'text'], yaml: ['#e8a4c6', 'text'], ini: ['#ccd4e2', 'text'], toml: ['#e8a4c6', 'text'], pdf: ['#ff7d7d', 'text'],
    png: ['#7fdda0', 'image'], jpg: ['#7fdda0', 'image'], jpeg: ['#7fdda0', 'image'], webp: ['#7fdda0', 'image'], gif: ['#7fdda0', 'image'], svg: ['#ffc56b', 'image'], mp3: ['#ff8abf', 'audio'], wav: ['#ff8abf', 'audio'], m4a: ['#ff8abf', 'audio'], ogg: ['#ff8abf', 'audio'], flac: ['#ff8abf', 'audio'], mp4: ['#b99aff', 'video'], webm: ['#b99aff', 'video'], mov: ['#b99aff', 'video'], zip: ['#e9bd74', 'zip'], rar: ['#e9bd74', 'zip'], '7z': ['#e9bd74', 'zip']
  };
  const INSIDE = { text: 'M17 23h14M17 27.500h14M17 32h8.500', image: 'M16.500 34l5-5.500 3.500 3.500 2.500-2.500 4 4.500M27.500 23.500a1.700 1.700 0 1 1-3.400 0 1.700 1.700 0 0 1 3.400 0Z', audio: 'M20.500 32.500V24l8.500-1.700v8.500M20.500 32.500a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM29 30.800a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z', video: 'M20.500 23v9.500l8-4.750Z', zip: 'M24 6v3M24 12v3M24 18v3M22 25h4v5.500h-4Z', blank: '' };
  const typeOf = name => TYPES[(/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]?.toLowerCase()] || ['#b9c1cf', 'blank'];
  function folder(kind = '', color = '') { return `<svg class="fi" viewBox="0 0 48 48"${color ? ` style="--fi:${color}"` : ''}><path d="M5 17v-4.500A4.500 4.500 0 0 1 9.500 8h7.300c1.300 0 2.500.6 3.400 1.600L22.500 12h16a4.500 4.500 0 0 1 4.500 4.500V18"/><path class="f" d="M7 17h34a3.500 3.500 0 0 1 3.450 4.100l-2.200 13.200A5 5 0 0 1 37.300 38.500H10.700a5 5 0 0 1-4.950-4.200L3.550 21.100A3.500 3.500 0 0 1 7 17Z"/>${GLYPH[kind] ? `<path class="g" d="${GLYPH[kind]}"/>` : ''}</svg>`; }
  function file(name) { const [c, k] = typeOf(name), ext = (/\.([a-z0-9]{1,4})$/i.exec(name || '') || [])[1]; return `<svg class="fi" viewBox="0 0 48 48" style="--fi:${c}"><path class="f" d="M13.500 4h14.200c1.200 0 2.300.5 3.200 1.300l7.300 7.300c.8.900 1.300 2 1.300 3.200v23.700a4.500 4.500 0 0 1-4.500 4.500h-21.500A4.500 4.500 0 0 1 9 39.500v-31A4.500 4.500 0 0 1 13.500 4Z"/><path d="M28.500 4.500v8A3.500 3.500 0 0 0 32 16h7"/>${k === 'code' ? `<text x="24" y="33.500">${ext.toUpperCase()}</text>` : INSIDE[k] ? `<path class="g" d="${INSIDE[k]}"/>` : ''}</svg>`; }
  const trash = () => '<svg class="fi" viewBox="0 0 48 48" style="--fi:#c3cad8"><path d="M8 12.500h32M19 12.500V9a3 3 0 0 1 3-3h4a3 3 0 0 1 3 3v3.500"/><path class="f" d="M11.500 12.500h25l-1.900 25.300a4.500 4.500 0 0 1-4.500 4.200H17.900a4.500 4.500 0 0 1-4.500-4.200Z"/><path class="g" d="M20 20.500l.7 14M28 20.500l-.7 14"/></svg>';
  // the same types, small: a coloured mark for lists and tabs
  const MARK = { html: '&lt;&gt;', htm: '&lt;&gt;', xml: '&lt;&gt;', css: '#', js: 'JS', mjs: 'JS', jsx: 'JX', ts: 'TS', tsx: 'TX', json: '{}', py: 'PY', sh: '$_', md: 'M\u2193', c: 'C', cpp: 'C+', h: 'H', rs: 'RS', go: 'GO', java: 'JV' };
  function mark(name) { const e = (/\.([a-z0-9]+)$/i.exec(name || '') || [])[1]?.toLowerCase(), [c, k] = typeOf(name); return `<span class="fm" style="--fi:${c}" aria-hidden="true">${MARK[e] || UI[{ image: 'image', audio: 'music', video: 'video' }[k] || 'file']}</span>`; }

  return { ui, app, batterySvg, folder, file, trash, mark, UI, APPS };
})();

