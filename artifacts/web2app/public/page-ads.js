(() => {
  const scriptUrl = document.currentScript?.src;
  const scriptPath = scriptUrl
    ? new URL(scriptUrl, window.location.href).pathname.replace(/\/page-ads\.js$/, '')
    : '';
  const configPath = `${scriptPath}/api/public/config`;
  const slots = new Map(
    Array.from(document.querySelectorAll('[data-adsense-slot]')).map((slot) => [
      slot.dataset.adsenseSlot,
      slot,
    ]),
  );
  if (!slots.size) return;

  fetch(configPath, { headers: { Accept: 'application/json' } })
    .then((response) => (response.ok ? response.json() : null))
    .then((config) => {
      const unitIsUsable = (candidate) =>
        candidate?.isActive !== false &&
        ['content', 'footer'].includes(candidate.placement) &&
        slots.has(candidate.placement) &&
        /^ca-pub-\d{16,20}$/.test(candidate.clientId ?? '') &&
        /^\d{6,20}$/.test(candidate.slotId ?? '');
      const activeUnits = Array.isArray(config?.activeAds)
        ? config.activeAds.filter(unitIsUsable)
        : [];
      const unit = ['content', 'footer']
        .map((placementName) =>
          activeUnits.find((candidate) => candidate.placement === placementName),
        )
        .find(Boolean);
      if (!unit) {
        slots.forEach((slot) => slot.remove());
        return;
      }
      const placement = slots.get(unit.placement);
      slots.forEach((slot) => {
        if (slot !== placement) slot.remove();
      });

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
    .catch(() => slots.forEach((slot) => slot.remove()));
})();
