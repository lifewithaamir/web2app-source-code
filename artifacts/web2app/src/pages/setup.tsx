import { useState, useEffect } from 'react';
import { useLocation } from 'wouter';
import { themes, ThemeId, applyTheme } from '@/lib/themes';
import { Globe, ArrowRight, Smartphone } from 'lucide-react';
import appConfig from '@/config.js';

export default function SetupScreen() {
  const [, setLocation] = useLocation();
  const [url, setUrl] = useState('');
  const [selectedTheme, setSelectedTheme] = useState<ThemeId>(
    appConfig.themeSettings.defaultTheme as ThemeId,
  );

  useEffect(() => {
    const savedUrl = localStorage.getItem('web2app_url');
    setUrl(savedUrl || appConfig.websiteUrl);

    const savedTheme = localStorage.getItem('web2app_theme') as ThemeId;
    if (savedTheme && themes.some(t => t.id === savedTheme)) {
      setSelectedTheme(savedTheme);
      applyTheme(savedTheme);
    } else {
      applyTheme(appConfig.themeSettings.defaultTheme as ThemeId);
    }
  }, [setLocation]);

  const handleLaunch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    let finalUrl = url.trim();
    if (!/^https?:\/\//i.test(finalUrl)) {
      finalUrl = 'https://' + finalUrl;
    }

    localStorage.setItem('web2app_url', finalUrl);
    localStorage.setItem('web2app_theme', selectedTheme);
    applyTheme(selectedTheme);

    setLocation('/viewer');
  };

  return (
    <div className="min-h-[100dvh] bg-slate-950 text-white flex flex-col font-sans overflow-x-hidden">
      {/* Header */}
      <header className="pt-8 sm:pt-12 pb-5 sm:pb-8 px-4 sm:px-6 text-center safe-top">
        <div className="inline-flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-gradient-to-br from-yellow-400 to-yellow-600 text-slate-900 mb-4 sm:mb-6 shadow-[0_0_40px_rgba(234,179,8,0.2)]">
          <Smartphone size={28} className="sm:hidden" />
          <Smartphone size={32} className="hidden sm:block" />
        </div>
        <h1 className="text-3xl sm:text-4xl md:text-5xl font-extrabold tracking-tight mb-2 sm:mb-4">{appConfig.appName}</h1>
        <p className="text-sm sm:text-base text-slate-400 max-w-xs sm:max-w-md mx-auto leading-relaxed">
          Turn Your Website Into a Mobile App
        </p>
      </header>

      {/* Main content */}
      <main className="flex-1 w-full max-w-3xl mx-auto px-4 sm:px-6 flex flex-col gap-6 sm:gap-10">
        {/* URL Form Card */}
        <section className="bg-slate-900/50 border border-slate-800 rounded-2xl sm:rounded-3xl p-5 sm:p-6 md:p-8 backdrop-blur-sm shadow-xl">
          <form onSubmit={handleLaunch} className="flex flex-col gap-4">
            <label htmlFor="url-input" className="text-sm font-semibold text-slate-300">
              Enter Your Website URL
            </label>
            <div className="relative flex items-center">
              <Globe className="absolute left-4 text-slate-500 shrink-0" size={18} />
              <input
                id="url-input"
                type="url"
                inputMode="url"
                autoComplete="url"
                value={url}
                onChange={e => setUrl(e.target.value)}
                placeholder="example.com"
                className="w-full bg-slate-950 border-2 border-slate-800 rounded-xl py-4 pl-11 pr-4 text-white focus:outline-none focus:border-yellow-500 transition-colors text-base sm:text-lg placeholder:text-slate-600"
                required
                data-testid="input-url"
              />
            </div>

            <button
              type="submit"
              className="mt-2 w-full bg-yellow-500 hover:bg-yellow-400 active:bg-yellow-600 text-slate-950 font-bold text-base sm:text-lg py-4 rounded-xl flex items-center justify-center gap-2 transition-all shadow-lg shadow-yellow-500/20 hover:shadow-yellow-500/40 touch-manipulation select-none min-h-[56px]"
              data-testid="button-launch"
            >
              Launch App <ArrowRight size={20} />
            </button>
          </form>
        </section>

        {/* Theme Selector */}
        <section className="flex flex-col gap-4 pb-8 sm:pb-12">
          <h2 className="text-base sm:text-lg font-bold text-slate-200">Select App Theme</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            {themes.map(theme => (
              <button
                key={theme.id}
                type="button"
                onClick={() => {
                  setSelectedTheme(theme.id);
                  applyTheme(theme.id);
                }}
                className={`relative flex flex-col text-left rounded-xl sm:rounded-2xl overflow-hidden border-2 transition-all touch-manipulation select-none ${
                  selectedTheme === theme.id
                    ? 'border-yellow-500 scale-[1.02] shadow-[0_0_20px_rgba(234,179,8,0.15)]'
                    : 'border-slate-800 active:scale-[0.98]'
                }`}
                data-testid={`theme-card-${theme.id}`}
              >
                {/* Colour preview */}
                <div
                  className="h-16 sm:h-20 w-full"
                  style={{ backgroundColor: theme.colors.bg }}
                >
                  <div
                    className="h-full w-1/3 ml-auto"
                    style={{ backgroundColor: theme.colors.accent, opacity: 0.85 }}
                  />
                </div>
                {/* Label */}
                <div className="p-3 sm:p-4 bg-slate-900 border-t border-slate-800">
                  <p
                    className="font-semibold text-xs sm:text-sm leading-tight"
                    style={{ color: selectedTheme === theme.id ? '#eab308' : 'white' }}
                  >
                    {theme.name}
                  </p>
                </div>
                {/* Selected dot */}
                {selectedTheme === theme.id && (
                  <div className="absolute top-2 right-2 w-4 h-4 rounded-full bg-yellow-500 shadow-sm flex items-center justify-center border-2 border-slate-900" />
                )}
              </button>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer
        className="py-5 sm:py-8 px-4 text-center text-slate-500 text-xs sm:text-sm border-t border-slate-900 bg-slate-950"
        style={{ paddingBottom: 'max(1.25rem, env(safe-area-inset-bottom, 0px))' }}
      >
        <p className="mb-1 sm:mb-2">Developed by CH Aamir Habib</p>
        <p className="font-bold text-yellow-500/80">Full Custom App: $20 USD Lifetime</p>
      </footer>

    </div>
  );
}
