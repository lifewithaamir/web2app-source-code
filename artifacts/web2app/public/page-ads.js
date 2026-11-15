(() => {
  const placement = document.querySelector('[data-adsense-slot="content"]');
  if (!placement) return;

  fetch('/api/public/config', { headers: { Accept: 'application/json' } })
    .then((response) => (response.ok ? response.json() : null))
    .then((config) => {
      const unit = Array.isArray(config?.activeAds)
        ? config.activeAds.find((candidate) =>
            candidate?.isActive !== false &&
            candidate.placement === 'content' &&
            /^ca-pub-\d{16,20}$/.test(candidate.clientId ?? '') &&
            /^\d{6,20}$/.test(candidate.slotId ?? ''),
          )
        : null;
      if (!unit) {
        placement.remove();
        return;
      }

      const ad = document.createElement('ins');
      ad.className = 'adsbygoogle';
      ad.style.display = 'block';
      ad.dataset.adClient = unit.clientId;
      ad.dataset.adSlot = unit.slotId;
      ad.dataset.adFormat = unit.format || 'auto';
      ad.dataset.fullWidthResponsive = String(unit.responsive !== false);
      ad.setAttribute('aria-label', unit.name || 'Sponsored content');
      placement.append(ad);

      const scriptSource =
        'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' +
        encodeURIComponent(unit.clientId);
      const alreadyLoaded = Array.from(document.scripts).some(
        (script) => script.src === scriptSource,
      );
      if (!alreadyLoaded) {
        const script = document.createElement('script');
        script.id = `webtoapp-adsense-loader-${unit.clientId}`;
        script.async = true;
        script.crossOrigin = 'anonymous';
        script.src = scriptSource;
        document.head.append(script);
      }

      const adsWindow = window;
      adsWindow.adsbygoogle = adsWindow.adsbygoogle || [];
      adsWindow.adsbygoogle.push({});
    })
    .catch(() => placement.remove());
})();
