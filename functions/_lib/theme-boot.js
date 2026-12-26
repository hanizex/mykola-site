// Runs in <head> before the first paint, on every page. The theme chosen with the button wins; otherwise the page follows
// the device (OS or browser); light when the browser does not say (owner, 26 Dec 2026). public/assets/site.js has the button.
export const THEME_BOOT = "<script>(function(){var t;try{t=localStorage.getItem('mk-theme')}catch(e){}if(t!=='light'&&t!=='dark'){t='light';try{if(matchMedia('(prefers-color-scheme: dark)').matches)t='dark'}catch(e){}}document.documentElement.setAttribute('data-theme',t)})()</script>";
// the script before 26 Dec 2026 (dark unless the button said otherwise): still in hand-written pages and in stored private pages
export const OLD_THEME_BOOT = "<script>try{var t=localStorage.getItem('mk-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t);}catch(e){}</script>";
