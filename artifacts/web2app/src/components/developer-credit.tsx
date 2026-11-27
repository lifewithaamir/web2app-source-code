import { useEffect, useRef, useState, type ReactElement } from 'react';
import { X } from 'lucide-react';
import { ENGLISH_MESSAGES } from '@/lib/i18n/messages';
import { useLanguage } from '@/lib/i18n';

const animals = ['puppy', 'cat', 'duck', 'bunny', 'panda', 'fox', 'bear'] as const;
const entrances = ['pop', 'bounce', 'orbit', 'burst', 'race', 'jet', 'soft'] as const;
const exits = ['shrink', 'float', 'spin', 'dash', 'swoop', 'fold', 'fade'] as const;
type Animal = (typeof animals)[number];

function AnimalArtwork({ animal }: { animal: Animal }) {
  const earArt: Record<Animal, ReactElement> = {
    puppy: <><path d="M25 34C9 25 11 51 25 52M55 34c16-9 14 17 0 18" fill="#9b6146"/><path d="M24 37c-8-5-9 8-2 10m32-10c8-5 9 8 2 10" fill="#d79770"/></>,
    cat: <><path d="m23 37-2-21 17 12m4 0 17-12-2 21" fill="#deaa72"/><path d="m25 32-1-10 9 7m8 0 9-7-1 10" fill="#efc5a2"/></>,
    duck: <path d="M39 18c4-7 10-6 13-2-4 1-7 3-8 7" fill="#e0a04a"/>,
    bunny: <><path d="M29 34c-11-29 3-31 9-5m3 0c6-26 20-24 9 5" fill="#e8d4c1"/><path d="M32 29c-6-20 1-20 4-3m10 0c3-17 10-17 4 3" fill="#d98e91"/></>,
    panda: <><path d="M26 30c-9-12 3-24 13-11 10-13 22-1 13 11" fill="#303c43"/><path d="M28 29c-4-7 2-13 8-7m10 0c6-6 12 0 8 7" fill="#f6f1e4"/></>,
    fox: <><path d="m24 37-8-22 24 11 24-11-8 22" fill="#d87948"/><path d="m25 31-4-10 13 7m12 0 13-7-4 10" fill="#f3cc9f"/></>,
    bear: <><circle cx="27" cy="25" r="10" fill="#a87553"/><circle cx="53" cy="25" r="10" fill="#a87553"/><circle cx="27" cy="25" r="5" fill="#e5bda0"/><circle cx="53" cy="25" r="5" fill="#e5bda0"/></>,
  };
  const face: Record<Animal, string> = {
    puppy: '#dca078', cat: '#e5b87e', duck: '#f2cf59', bunny: '#ead9c7',
    panda: '#f4f0e7', fox: '#e58a54', bear: '#b98460',
  };
  return <svg className={`developer-animal developer-animal-${animal}`} viewBox="0 0 92 100" aria-hidden="true">
    <ellipse cx="43" cy="88" rx="24" ry="7" fill="#d6e5dd"/>
    <path d="M27 80c0-17 4-27 15-27s16 10 16 27v7H27z" fill={animal === 'panda' ? '#343f44' : face[animal]}/>
    {earArt[animal]}
    <ellipse cx="41" cy="39" rx="22" ry="21" fill={face[animal]}/>
    {animal === 'panda' && <><ellipse cx="32" cy="37" rx="5" ry="7" fill="#344047"/><ellipse cx="50" cy="37" rx="5" ry="7" fill="#344047"/></>}
    {animal === 'duck' && <path d="M36 44h15l-7.5 6z" fill="#dc7952"/>}
    <circle cx="34" cy="38" r="1.8" fill="#2d3840"/><circle cx="49" cy="38" r="1.8" fill="#2d3840"/>
    <path d="M39 45q3 3 6 0" fill="none" stroke="#6c4b40" strokeWidth="1.8" strokeLinecap="round"/>
    <path d="M55 66c11 0 16-4 22-10" fill="none" stroke={animal === 'panda' ? '#f4f0e7' : face[animal]} strokeWidth="8" strokeLinecap="round"/>
    <path d="M77 56V20" stroke="#53685e" strokeWidth="2"/>
    <g className="developer-credit-flag">
      <path d="M78 21h-1V52c14-2 14-25 1-31Z" fill="#fff"/>
      <path d="M80 21c10 4 10 22 0 27V21Z" fill="#087a4d"/>
      <path d="M80 29c-5 2-6 8-2 11 2 2 5 1 6-1-3 1-6-1-6-4 0-3 2-5 5-5-1-1-2-1-3-1Z" fill="#fff"/>
      <path d="m85 29 .8 1.7 1.8.3-1.3 1.2.3 1.8-1.6-.9-1.6.9.3-1.8-1.3-1.2 1.8-.3z" fill="#fff"/>
    </g>
    <path d="M56 67c7 0 12-3 18-8" fill="none" stroke={animal === 'panda' ? '#f4f0e7' : face[animal]} strokeWidth="6" strokeLinecap="round"/>
  </svg>;
}

export function DeveloperCredit() {
  const { t, language } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [isClosing, setIsClosing] = useState(false);
  const [animal, setAnimal] = useState<Animal>('puppy');
  const [animation, setAnimation] = useState({ enter: 'pop', exit: 'fade' });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popupRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const returnFocusRef = useRef(true);
  const closeTimerRef = useRef<number | null>(null);

  const dismiss = () => {
    if (!isOpen || isClosing) return;
    setIsClosing(true);
    const reducedMotion = typeof window.matchMedia === 'function'
      && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    closeTimerRef.current = window.setTimeout(() => {
      setIsOpen(false);
      setIsClosing(false);
      closeTimerRef.current = null;
    }, reducedMotion ? 0 : 420);
  };

  const open = () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
    returnFocusRef.current = true;
    setAnimal(animals[Math.floor(Math.random() * animals.length)]);
    setAnimation({
      enter: entrances[Math.floor(Math.random() * entrances.length)],
      exit: exits[Math.floor(Math.random() * exits.length)],
    });
    wasOpenRef.current = true;
    setIsClosing(false);
    setIsOpen(true);
  };

  useEffect(() => {
    if (!isOpen) {
      if (wasOpenRef.current) {
        if (returnFocusRef.current) triggerRef.current?.focus();
        wasOpenRef.current = false;
      }
      return;
    }
    closeRef.current?.focus();
    const autoClose = window.setTimeout(dismiss, 5000);
    const closeOnOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !popupRef.current?.contains(event.target) && !triggerRef.current?.contains(event.target)) {
        returnFocusRef.current = false;
        dismiss();
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    document.addEventListener('pointerdown', closeOnOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      window.clearTimeout(autoClose);
      document.removeEventListener('pointerdown', closeOnOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen, isClosing]);

  useEffect(() => () => {
    if (closeTimerRef.current !== null) window.clearTimeout(closeTimerRef.current);
  }, []);

  return <span className="developer-credit-wrap">
    <button
      ref={triggerRef}
      type="button"
      className="developer-credit-trigger"
      aria-label={t(ENGLISH_MESSAGES.developerCreditOpen)}
      aria-haspopup="dialog"
      aria-expanded={isOpen}
      aria-controls="developer-credit-popup"
      onClick={() => isOpen ? dismiss() : open()}
      data-testid="button-developer-credit"
    >CH Aamir Habib</button>
    {isOpen && <div
      ref={popupRef}
      id="developer-credit-popup"
      className={`developer-credit-popup ${isClosing ? `is-closing exit-${animation.exit}` : `enter-${animation.enter}`}`}
      role="dialog"
      aria-modal="false"
      aria-labelledby="developer-credit-title"
      dir={language === 'ar' || language === 'ur' ? 'rtl' : 'ltr'}
      data-testid="dialog-developer-credit"
    >
      <button
        ref={closeRef}
        type="button"
        className="developer-credit-close"
        aria-label={t(ENGLISH_MESSAGES.close)}
        onClick={dismiss}
        data-testid="button-close-developer-credit"
      ><X size={15} aria-hidden="true"/></button>
      <div className="developer-credit-art"><AnimalArtwork animal={animal}/></div>
      <div className="developer-credit-copy">
        <span>{t(ENGLISH_MESSAGES.developerCreditHello)}</span>
        <h2 id="developer-credit-title">CH Aamir Habib</h2>
        <p>{t(ENGLISH_MESSAGES.developerCreditArtworkAlt)}</p>
      </div>
    </div>}
  </span>;
}
