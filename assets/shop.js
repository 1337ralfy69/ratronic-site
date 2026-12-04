// Shared by every page: where the shop worker lives, and anonymous page/click counting.
// Set the address after deploying /worker, e.g. 'https://ratronic-shop.YOURNAME.workers.dev' (no trailing slash).
// While it is empty nothing is counted.
window.RATRONIC_SHOP = 'https://ratronic-shop.ratronic.workers.dev';

// Counts only: no cookies, nothing stored about the visitor.
// Open any page once with ?notrack=1 to stop this browser being counted (?notrack=0 undoes it).
window.ratronicTrack = function (page, event) {
  try {
    var q = new URLSearchParams(location.search).get('notrack');
    if (q === '1') localStorage.setItem('ratronic_notrack', '1');
    if (q === '0') localStorage.removeItem('ratronic_notrack');
    if (!window.RATRONIC_SHOP || localStorage.getItem('ratronic_notrack')) return;
    var url = window.RATRONIC_SHOP + '/t', body = JSON.stringify({ p: page, e: event });
    if (!(navigator.sendBeacon && navigator.sendBeacon(url, body))) {
      fetch(url, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });
    }
  } catch (e) {}
};
