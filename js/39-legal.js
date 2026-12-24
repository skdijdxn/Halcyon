// The Halcyon License Agreement. Change CONTACT to an address people can write to. When you change what it says, raise VERSION: everyone is asked again.
window.HalcyonLegal = (() => {
  'use strict';
  const OWNER = 'Itsuki\u2019s Chat Hub', YEAR = 2026;
  const mark = () => { const y = new Date().getFullYear(); return `\u00a9 ${y > YEAR ? `${YEAR}\u2013${y}` : YEAR} ${OWNER}`; };
  const VERSION = 2, UPDATED = 'December 23, 2026';
  const CONTACT = 'the owner\u2019s account in Itsuki\u2019s Chat Hub';
  const T = [
    ['The short version', [
      'This box is a summary to help you. The numbered sections below it are the actual agreement.',
      ['Halcyon is free to use. You can\u2019t sell it, copy it as your own, or use it to hurt people.', 'You need to be at least 13 years old, or older where your country\u2019s law says so.', 'What you make in Halcyon stays yours. If you have an account it is encrypted on your device before it is saved, and the owner can\u2019t read it.', 'Lose both your password and your recovery code and nobody can get that data back.', 'Websites, games and music come from other people. They have their own rules, and Halcyon doesn\u2019t control them.', 'Halcyon is a hobby project, provided as it is, with no promise that it will always work.']]],
    ['1. Words used here', [
      '\u201cHalcyon\u201d means the desktop that runs in your browser, with its design, code, artwork, built-in apps and account system. \u201cThe owner\u201d, \u201cwe\u201d and \u201cus\u201d mean Itsuki\u2019s Chat Hub, and the person who runs it and Halcyon. \u201cYou\u201d means the person using it, and a parent or guardian who agrees for a minor.',
      '\u201cYour content\u201d means what you put into Halcyon: notes, files, tasks, code, songs you upload, pictures, settings, your profile and your saved games. \u201cOutside services\u201d means anything Halcyon can open or connect to that somebody else runs. \u201cAccount\u201d means a Halcyon account. A Chat Hub account is a separate thing with its own rules.']],
    ['2. Agreeing to this', [
      'You agree to this agreement when you enter Halcyon after being shown it, or when you make an account. If you don\u2019t agree, don\u2019t use Halcyon.',
      'You must be at least 13. If the law where you live sets a higher age for making an online account without a parent, you need to be that age or have a parent or guardian agree for you. If you use Halcyon on a device or network that belongs to a school, an employer or a family member, their rules still apply to you, and nothing here gives you permission to break them.']],
    ['3. What you may do', [
      'We give you a personal, free, non-exclusive, non-transferable permission to use Halcyon in your browser for your own, non-commercial use, for as long as you follow this agreement. We can take that permission back as section 14 explains.',
      'You may take screenshots and videos of Halcyon, share them, and talk about it anywhere, including in videos that earn money.']],
    ['4. What you may not do with Halcyon itself', [
      'Halcyon is copyright \u00a9 2026 Itsuki\u2019s Chat Hub. That covers its name, logo, design and own code. It does not cover the open-source software, wallpapers, music and games made by others, which belong to their makers.',
      'Unless we have said yes in writing, or a law or an open-source license gives you the right anyway, you may not:',
      ['sell Halcyon, rent it out, or charge people to use it;', 'publish a copy, or a changed copy, under any name;', 'remove credits, names or license notices, or say that you made it;', 'use the Halcyon name, bird logo or look in a way that makes people think your project is ours;', 'use someone else\u2019s copy of Halcyon to collect logins, or make a page that imitates Halcyon\u2019s log-in screen.'],
      'The wallpapers were made by other artists and are included for use inside Halcyon. This agreement doesn\u2019t give you any right to use them elsewhere.']],
    ['5. Rules for using it', [
      'When you use Halcyon, including its browser, code editor, terminal, AI chat and account system, you may not:',
      ['break the law, or help someone else break it;', 'harass, threaten, stalk, impersonate or expose private information about anyone;', 'store, share or look for sexual content involving minors, in any form;', 'spread malware, phishing pages or scams;', 'get into accounts, devices, networks or data that aren\u2019t yours, or try to;', 'get past Halcyon\u2019s security, its database rules or its limits, or test them on accounts other than your own;', 'overload Halcyon or an outside service, make accounts automatically, or use accounts to store data for something other than Halcyon;', 'use Halcyon to copy or share music, games, films or other work when you don\u2019t have the right to.'],
      'If you find a security problem, please tell us privately before telling others, and don\u2019t look at or change other people\u2019s data. We won\u2019t hold an honest report against you.']],
    ['6. Accounts', [
      'You don\u2019t need an account. As a Guest, everything stays in the browser you are using.',
      'An account is a username or an email address, and a password. Give a real email address if you use one. Pick a password you don\u2019t use elsewhere, and don\u2019t share it. You are responsible for what happens in your account until you tell us that somebody else has got in.',
      'When you make an account you get a recovery code. It is shown once and we don\u2019t have a copy. If your password is reset by email, the recovery code is the only thing that can open what you saved before. If you signed up with a username and no email, there is no password reset at all. Without your password and your recovery code, your saved data is gone for good. We can\u2019t open it for you, whoever asks.',
      'Accounts have limits, such as ten saved songs of up to about 10 MB each. We may change the limits, and we will try not to make existing data disappear when we do.']],
    ['7. Your content stays yours', [
      'You keep all your rights to your content. We don\u2019t claim it, sell it, show it to others or use it to train AI.',
      'To save it, we need your permission to store encrypted copies of it and send them back to your devices. You give us that permission for as long as the content is in your account, and for nothing else.',
      'Only upload things you have the right to use. For songs, that means music you made, music you bought a file of, or music whose owner allows it. Uploaded songs are for your own listening. Halcyon has no way to share them with others, and you may not use an account to pass them around.',
      'Keep your own copies of anything important. Saving to an account isn\u2019t a backup service.']],
    ['8. Privacy: what is saved, and where', [
      'As a Guest, your notes, files, settings, chats, uploads and saved games are kept in your browser\u2019s storage. We don\u2019t receive them. Clearing your browser\u2019s site data deletes them.',
      'With an account, the following is stored in Google Firebase, a service run by Google:',
      ['your username or email address, the times the account was made and last used, and a password check value. Halcyon turns your password into a different value on your device first, so Google and we never get the password you typed. One exception: if you set a new password on the reset page sent by email, that page belongs to Google and receives it;', 'your content, settings, profile, linked Chat Hub sign-ins and uploaded songs, all encrypted on your device with a key we don\u2019t have;', 'how big those encrypted boxes are, how often they change, and when.'],
      'Like any web service, Google also sees your IP address and basic details of your browser when you connect, and handles them under its own privacy policy. Halcyon has no ads, analytics or trackers of its own.',
      'A Chat Hub account you link is used only to sign you in to Chat Hub. What you send in Chat Hub is not covered by this encryption and follows Chat Hub\u2019s own rules.',
      'Outside services see what you do with them. Pages you open in Halcyon\u2019s browser travel through a relay server. By default that is one of a few free public relays run by other people, listed in Settings, or one you pick yourself. The people running a relay can see your IP address and which sites you connect to. Don\u2019t type passwords or payment details into websites through a relay you don\u2019t trust.', 'What you write to Halcyon AI, and the project files you ask it about in the code editor, are sent to Surge, our AI service on Cloudflare, and from there to Groq, which runs the AI models. Surge counts how much each connection uses, to share its limit fairly. Don\u2019t send it passwords or other private details.',
      'On a shared computer, log out when you are done. Logging out removes your account\u2019s data from that browser.']],
    ['9. Your choices about your data', [
      'You can see and change your data in Halcyon at any time, export it from Settings, and delete your account from Settings, then Account. Deleting it removes your saved data and your login from our database right away. Google may keep backup copies for a limited time.',
      'Depending on where you live, the law may give you more rights, such as asking what is kept about you or complaining to a data protection authority. Contact us and we will help. Because your content is encrypted, we can only confirm that it exists, not what it says.',
      'We don\u2019t knowingly keep accounts of children under 13. If you believe a child has made one, contact us and we will delete it.']],
    ['10. Things made by others', [
      'Halcyon opens and connects to outside services when you use certain apps: websites in the browser, lists of games and the games themselves, music search, Audius, Apple\u2019s song previews, lyrics, weather, AI chat through Surge and Groq, public relay servers, and Chat Hub. We don\u2019t make, own, check or control these. They can change, stop working, contain mistakes, or have terms of their own that you need to follow.',
      'Showing a link, a game or a song doesn\u2019t mean that we recommend it or that its owner is connected with us. Whether you may play a song or a game where you live is between you and the people who own it.',
      'Names, logos and brands of others belong to them. Halcyon is not made or approved by Google, Apple, Audius, Groq, Mercury Workshop or any other company named in it.',
      'AI answers can be wrong. Don\u2019t rely on them for medical, legal, financial or safety decisions.']],
    ['11. Reporting copyright problems', [
      'If you own something that Halcyon shows or links to and you want it gone, contact us with: what the work is; exactly where it appears; how to reach you; a statement that you believe in good faith that the use isn\u2019t allowed; a statement that what you say is accurate and that you are the owner or act for them; and your signature or typed full name.',
      'We will look at it promptly and remove links or features where that is right. Files hosted by outside services have to be reported to them as well, since we can\u2019t delete those. We may close the accounts of people who keep breaking other people\u2019s copyright.']],
    ['12. Open-source software', [
      'Halcyon includes software made by others under open-source licenses, among them Scramjet and Epoxy by Mercury Workshop (GNU AGPL 3.0), and the Firebase SDK (Apache License 2.0). Those licenses, and not this agreement, apply to those parts. Nothing here limits the rights they give you, including the right to copy, change and reverse engineer them. The license files and where to get the source code are in the Halcyon folder.']],
    ['13. Changes to Halcyon and to this agreement', [
      'We may add, change or remove features, and we may stop running Halcyon. If we plan to shut down accounts for good, we will try to say so ahead of time so you can export your data.',
      'We may change this agreement. When a change matters, Halcyon shows it to you and asks again before you go on. If you don\u2019t agree with the new version, stop using Halcyon and delete your account.']],
    ['14. Ending it', [
      'You can stop at any time by not using Halcyon and, if you have one, deleting your account.',
      'We may limit or close an account, or stop someone from using Halcyon, if they break this agreement, put others at risk, or if the law requires it. Where it is reasonable, we will say why. Sections 4, 7, 10, 12, 15, 16, 17 and 18 stay in force afterwards.']],
    ['15. No promises', [
      'Halcyon is free and is provided \u201cas is\u201d and \u201cas available\u201d. As far as the law allows, we make no promises of any kind about it, whether stated or implied, including that it will be fit for a particular purpose, always available, free of mistakes, or completely secure. We work to keep it safe, but no system on the internet is perfectly secure.']],
    ['16. Limits on what we owe', [
      'As far as the law allows, we aren\u2019t responsible for lost data, lost profits, damage to a device, or any indirect loss that comes from using Halcyon or not being able to use it, or from outside services. If we are found responsible anyway, the most we owe you in total is what you paid us to use Halcyon, or 20 US dollars if that is more.',
      'Some places don\u2019t allow limits like these. Where that is so, they apply only as far as they are allowed. Nothing in this agreement limits responsibility for things that can\u2019t be limited by law, or takes away rights you have as a consumer.']],
    ['17. If your use causes a claim', [
      'If somebody makes a claim against us because you broke this agreement or the law while using Halcyon, you agree to cover the reasonable costs that this causes us, as far as the law where you live allows it.']],
    ['18. The rest', [
      'The law of the place where the owner lives applies to this agreement, together with any consumer protection law of your own country that you can\u2019t give up. Please contact us first if there is a problem. Most things can be sorted out by talking.',
      'If one part of this agreement turns out not to be valid, the rest stays. If we don\u2019t enforce something once, we can still do it later. You can\u2019t hand this agreement to someone else. This is the whole agreement between you and us about Halcyon.']],
    ['19. Contact', [`Reach the owner through ${CONTACT}.`]]
  ];
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const html = () => `<article class="lg"><h1>Halcyon License Agreement</h1><p class="lg-date">Last changed ${UPDATED}</p>${T.map(([h, body], i) => `<section${i ? '' : ' class="lg-sum"'}><h2>${esc(h)}</h2>${body.map(b => Array.isArray(b) ? `<ul>${b.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : `<p>${esc(b)}</p>`).join('')}</section>`).join('')}</article>`;
  const text = () => `HALCYON LICENSE AGREEMENT\nCopyright \u00a9 2026 Itsuki\u2019s Chat Hub\nLast changed ${UPDATED}\n\n` + T.map(([h, body]) => h.toUpperCase() + '\n\n' + body.map(b => Array.isArray(b) ? b.map(x => '  - ' + x).join('\n') : b).join('\n\n')).join('\n\n\n') + '\n';
  const KEY = 'halcyon.terms';
  const accepted = () => +localStorage.getItem(KEY) >= VERSION, accept = () => localStorage.setItem(KEY, VERSION);
  return { VERSION, mark, html, text, accepted, accept };
})();
