# Halcyon

© 2026 Itsuki's Chat Hub. Open-source parts, wallpapers, music and games belong to their makers.

A desktop that runs in the browser. Upload everything in this folder to a normal web host, with `index.html` at the top level. To try it on your own computer, run `python3 -m http.server` here and open `http://localhost:8000`.

## What it loads
Nothing outside this folder is needed to start: fonts, apps, wallpapers and the Windows system are all included. A few apps talk to the internet because of what they do, and only once you open them: Browser, Games, Music, Weather, AI (needs your own Gemini key), and Chat Hub (it loads from GitHub and its messages live in Firebase).

The only key in here is the Firebase web config in `js/38-account.js`. It says which project to use and is meant to be public.

## Windows and DOS programs
`exe/` holds the program runner: Boxedwine with Wine 11 for 32-bit Windows programs, DOSBox for DOS. It adds about 100 MB, downloaded only when someone first starts a Windows program, then kept by their browser. Don't want it? Delete `exe/`, `js/35-app-exe.js` and its line in `index.html`, then run `python3 build_loader.py .`

Boxedwine, DOSBox and Wine are free software (GPL and LGPL). Keep the license files next to them. Source code: `@ai-ecoverse/wasm-boxedwine` 26.1.0-2, `@ai-ecoverse/boxedwine-fs` 48.0.0-1 and `emulators` 8.5.3 on npm, unmodified; see also `exe/wine/SOURCES-Wine-filesystem.md`.

## Chat Hub
`chathub.html` is the auto-update page: it loads the newest build from `jace01b-web/itsukis-chat-hub-obfuscated`, so publishing there updates it here.
`js/25-halcyon-link.js` keeps Chat Hub sign-ins (in the Halcyon account, or one on the device for guests), encrypted. Only the Chat Hub frame gets it, as `window.WavedICHLink`; don't rename that. Chat Hub 1.25.1 or newer draws the glass look and gives the Halcyon badge.

## Music and Games: where things come from
- Discover: Audius (`api.audius.co`, no key, songs shared by the artists) and Apple's public Top Songs list (30-second previews).
- Music search: unofficial servers that stream from Tidal and YouTube (`HIFI_APIS`, `STREAM_APIS`, `PIPED_APIS` in `js/23-music.js`; the app's screens are `js/23-music-app.js`). These can get takedowns or stop working. Discover never uses them.
- Games: lists and files from other people's GitHub repos through jsDelivr (`freebuisness`, `gmshelf/ugs`) and from truffled.lol. Nothing is stored here. Covers and games are downloaded when shown or opened; only the cards on screen exist.

## Stage (the desktop player)
`js/13-stage-lights.js` draws the edge lights (each look is a line of shader in `BODY`, plus the small pictures in `sheet()`), `js/14-stage-lyrics.js` the lyric styles, `js/16-stage.js` the player designs, queue and song background, `js/24-app-stage.js` its settings, `css/05-stage.css` how it all looks. It replaced an older player made by someone else; none of that code is left. Settings people had chosen carry over.

## Wallpapers
`wallpapers/<name>/` has each video in several sizes (`720.mp4`, `1080.mp4`, `1440.mp4`), plus `poster.webp` (the still picture shown while it loads), `thumb.webp` and `preview.mp4` (the picker). City Rain stops at 1080p because its original does.
Only one size is ever downloaded for playing. `js/36-wallpapers.js` picks it from the screen, the processor and memory, the connection, and whether the browser says it can play that size smoothly. If frames get dropped it goes one size down and remembers that for a week. A size you didn't upload is skipped for the next one down, so you can leave the 1440 files out to save space.
Every file here is under 25 MB, which is GitHub's limit for uploads on its website (100 files at a time).
`glass/<name>.webp` is a tiny blurred copy (480 px wide). Panels and windows show it instead of blurring the moving video on every frame, which was the main cause of lag. Settings > Appearance > Live glass blur brings the old way back.
To add one: make a folder with those files and the glass picture, then add a line at the top of `PRESETS` in `js/07-wallpaper.js`.

## Accounts
Accounts are optional. Guests keep everything in their browser. Logged in, settings, notes, files, tasks, code, playlists, AI chats, game saves, linked Chat Hub accounts and up to 10 songs (10 MB each) are saved to Firebase, encrypted on the device first.

Turn it on once, in the `halcyon-e7a2e` project at console.firebase.google.com:
1. Authentication > Sign-in method > Email/Password: enable it (leave "Email link" off).
2. Realtime Database > Rules: replace everything with `firebase/halcyon-rules.json` and publish.
3. Authentication > Settings > User actions: keep "Email enumeration protection" on.

How it protects people: the password is never sent. It's turned into two keys on the device (PBKDF2, 600,000 rounds): one logs in, the other opens the key that encrypts the data (AES-256-GCM). The database only holds encrypted boxes, and the rules let only the owner of a folder read or write it. Nobody, you included, can read or recover an account's data without its password or recovery code. Websites, games and code run from the IDE are sealed off from Halcyon's own storage.
Usernames without an email are stored as `name@halcyon.local`. The code is `js/38-account.js`, the rules are made by `firebase/make-rules.js`, and `js/vendor-firebase.js` is the Firebase SDK built from `firebase/fb-source.js`. A guest's browser never contacts Firebase.
Free plan: 1 GB stored, 10 GB downloaded a month, 100 people connected at once. A full set of 10 songs takes about 130 MB, so lower `MAX_SONGS` in `js/38-account.js` (and the song number in the rules) if many people use it.
Protect the GitHub account that hosts this with two-step login: whoever can change these files can change what everyone runs.

## License agreement
The text is in `js/39-legal.js`. Put an address people can write to in `CONTACT` at the top. Raise `VERSION` when you change it, and everyone is asked again. It was not written by a lawyer.

## Changing things
- Name: search for `Halcyon` in `index.html`, `js/` and `build_loader.py`.
- Logo: the bird is the `<path>` in `index.html`, `build_loader.py` and `js/33-shell.js`, and the icon in `js/08-state.js`.
- Look: `css/07-shell.css` has the colours, dock and launcher. `css/09-motion.css` has the top bar, the wallpaper picker and the animations.
- After adding, removing or renaming a file in `css/` or `js/`: `python3 build_loader.py .`
- Saved data keeps its old internal names (`wavedos.…`) so nobody loses their notes, files or settings.
