// Public pages of the forum used by the checks and screenshots: every page
// type that can be seen without an account. Pages behind a login (private
// conversations, account settings, alerts, the editor in its full form) are
// not reachable logged out; see the README.

export const BASE = "https://www.synology-forum.de";

export const PAGES = {
  home: "/",
  blog: "/blog/",
  forum: "/forums/dsm-erfahrungsberichte-und-diskussionen.492/",
  thread: "/threads/advanced-acme-automatische-ssl-zertifikate-ionos-lets-encrypt-zerossl.142185/",
  quote: "/threads/verschobene-dateien-kehren-zurueck.142223/",
  whatsnew: "/whats-new/posts/",
  activity: "/whats-new/latest-activity",
  search: "/search/?type=post",
  results: "/search/1/?q=hyper+backup&o=date",
  members: "/members/",
  memberlist: "/members/list/",
  member: "/members/jim_os.76437/",
  online: "/online/",
  login: "/login/",
  register: "/register/",
  resources: "/resources/",
  wiki: "/wiki/Hauptseite",
  page: "/pages/Festplatten-Kompatibilitaetsliste/",
  help: "/help/terms/",
  missing: "/threads/does-not-exist.1/"
};

// Hides the consent wall of the forum's consent manager in the test browser.
// Nothing is accepted or refused: the overlay is only removed from this one
// page view. It is added a moment after the page has loaded and carries
// inline !important styles, so it is removed whenever it appears; the
// scroll lock it sets on the page is lifted by a style rule (fighting over
// the class would loop with the consent script).
export const HIDE_CONSENT = `(() => {
  if (window.__hideConsent || !document.documentElement) return !!window.__hideConsent;
  window.__hideConsent = true;
  const st = document.createElement("style");
  st.textContent = "html.sp-message-open, html.sp-message-open body { overflow: auto !important; position: static !important; }";
  document.documentElement.appendChild(st);
  const clean = () => document.querySelectorAll('[id^="sp_message_container"]').forEach(e => e.remove());
  clean();
  new MutationObserver(clean).observe(document.documentElement, { childList: true, subtree: true });
  return true;
})()`;

// Opens a page and waits until it has settled. The page may navigate once
// more on its own right after loading (the consent manager does), so the
// overlay is hidden again afterwards.
export async function open(ff, url, sleep, wait = 2500) {
  await ff.go(url);
  const hide = () => ff.eval(HIDE_CONSENT).catch(() => false);
  await hide();
  await sleep(wait);
  await hide();
  await sleep(500);
}
