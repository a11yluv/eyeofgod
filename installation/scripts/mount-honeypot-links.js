(() => {
  'use strict';

  function mountHoneypotLinks(paths = ['admin.html', 'v2/admin.html']) {
    if (!document.body || document.getElementById('eog-crawler-links')) return null;
    const nav = document.createElement('nav');
    nav.id = 'eog-crawler-links';
    nav.setAttribute('aria-hidden', 'true');
    Object.assign(nav.style, {
      position: 'absolute', left: '-10000px', top: '0',
      width: '1px', height: '1px', overflow: 'hidden'
    });
    paths.forEach(path => {
      const anchor = document.createElement('a');
      anchor.href = path;
      anchor.tabIndex = -1;
      anchor.textContent = 'Archive';
      nav.appendChild(anchor);
    });
    document.body.appendChild(nav);
    return nav;
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = mountHoneypotLinks;
  else window.EOGMountHoneypotLinks = mountHoneypotLinks;
})();