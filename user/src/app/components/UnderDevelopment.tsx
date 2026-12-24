/**
 * Full-screen "under construction" notice. Shown in place of the whole app
 * unless VITE_UNDER_DEVELOPMENT=false (see App.tsx).
 */
const APP_LABEL = '';
const MESSAGE = 'We\'re building a brand-new shopping experience for you. Our team is hard at work and we\'ll be open for business very soon.';

function HazardStripe({ reverse = false }: { reverse?: boolean }) {
  return (
    <div
      aria-hidden="true"
      className={'uc-stripe h-5 w-full border-y-2 border-stone-900 sm:h-7' + (reverse ? ' uc-stripe-reverse' : '')}
      style={{
        backgroundImage: 'repeating-linear-gradient(-45deg, #facc15 0 28px, #1c1917 28px 56px)',
        backgroundSize: '79.2px 79.2px',
      }}
    />
  );
}

function ConstructionScene() {
  return (
    <svg viewBox="0 0 320 170" className="mx-auto h-auto w-64 sm:w-80" aria-hidden="true">
      {/* ground shadow */}
      <ellipse cx="160" cy="158" rx="150" ry="9" fill="#1c1917" opacity="0.12" />

      {/* left cone */}
      <g className="uc-bob">
        <rect x="28" y="140" width="64" height="12" rx="3" fill="#ea580c" />
        <path d="M48 140 L60 62 L72 140 Z" fill="#f97316" />
        <path d="M52.5 112 L67.5 112 L69.6 126 L50.4 126 Z" fill="#fff" />
        <path d="M56 89 L64 89 L65.6 99 L54.4 99 Z" fill="#fff" />
      </g>

      {/* barrier */}
      <g>
        <rect x="112" y="78" width="8" height="74" rx="2" fill="#44403c" />
        <rect x="200" y="78" width="8" height="74" rx="2" fill="#44403c" />
        <rect x="100" y="146" width="32" height="7" rx="2" fill="#292524" />
        <rect x="188" y="146" width="32" height="7" rx="2" fill="#292524" />
        <clipPath id="uc-bar-clip">
          <rect x="96" y="70" width="128" height="26" rx="4" />
        </clipPath>
        <g clipPath="url(#uc-bar-clip)">
          <rect x="96" y="70" width="128" height="26" fill="#facc15" />
          {Array.from({ length: 8 }).map((_, i) => (
            <path key={i} d={`M${86 + i * 26} 96 L${100 + i * 26} 70 L${112 + i * 26} 70 L${98 + i * 26} 96 Z`} fill="#1c1917" />
          ))}
        </g>
        <rect x="96" y="70" width="128" height="26" rx="4" fill="none" stroke="#1c1917" strokeWidth="3" />
        {/* warning lights */}
        <circle className="uc-blink" cx="116" cy="62" r="7" fill="#f59e0b" stroke="#1c1917" strokeWidth="2.5" />
        <circle className="uc-blink uc-blink-delay" cx="204" cy="62" r="7" fill="#f59e0b" stroke="#1c1917" strokeWidth="2.5" />
      </g>

      {/* right cone */}
      <g className="uc-bob uc-bob-delay">
        <rect x="236" y="140" width="56" height="12" rx="3" fill="#ea580c" />
        <path d="M254 140 L264 76 L274 140 Z" fill="#f97316" />
        <path d="M257.8 116 L270.2 116 L272 128 L256 128 Z" fill="#fff" />
        <path d="M260.6 97 L267.4 97 L268.7 106 L259.3 106 Z" fill="#fff" />
      </g>
    </svg>
  );
}

export function UnderDevelopment() {
  return (
    <div className="flex min-h-screen flex-col bg-[#fffbeb] text-stone-900">
      <style>{`
        @keyframes uc-slide { to { background-position: 79.2px 0; } }
        @keyframes uc-slide-rev { to { background-position: -79.2px 0; } }
        @keyframes uc-blink { 0%, 55%, 100% { opacity: 1; } 65%, 90% { opacity: .25; } }
        @keyframes uc-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
        .uc-stripe { animation: uc-slide 3s linear infinite; }
        .uc-stripe-reverse { animation-name: uc-slide-rev; }
        .uc-blink { animation: uc-blink 1.4s ease-in-out infinite; }
        .uc-blink-delay { animation-delay: .7s; }
        .uc-bob { animation: uc-bob 3s ease-in-out infinite; transform-box: fill-box; }
        .uc-bob-delay { animation-delay: 1.5s; }
        @media (prefers-reduced-motion: reduce) {
          .uc-stripe, .uc-blink, .uc-bob { animation: none !important; }
        }
      `}</style>

      <HazardStripe />

      <header className="mx-auto flex w-full max-w-5xl items-center justify-center px-6 pt-8">
        <span className="text-lg font-black tracking-[0.3em]">
          KANSUMER{APP_LABEL && <span className="ml-2 font-bold text-stone-500">{APP_LABEL.toUpperCase()}</span>}
        </span>
      </header>

      <main
        className="flex flex-1 items-center justify-center px-6 py-12"
        style={{
          backgroundImage: 'radial-gradient(#e7e5e4 1.2px, transparent 1.2px)',
          backgroundSize: '22px 22px',
        }}
      >
        <div className="w-full max-w-3xl text-center">
          <ConstructionScene />

          {/* Road-sign style heading */}
          <div className="mx-auto mt-8 inline-block -rotate-1 rounded-xl border-4 border-stone-900 bg-[#facc15] px-6 py-4 shadow-[6px_6px_0_0_#1c1917] sm:px-10">
            <h1 className="text-3xl font-black uppercase leading-none tracking-tight sm:whitespace-nowrap sm:text-5xl">Under construction</h1>
          </div>

          <p className="mx-auto mt-8 max-w-md text-base leading-relaxed text-stone-700 sm:text-lg">{MESSAGE}</p>

          <p className="mt-6 inline-flex items-center gap-2 rounded-full border-2 border-stone-900 bg-white px-4 py-1.5 text-sm font-bold">
            <span aria-hidden="true">⚠</span> Please check back soon
          </p>
        </div>
      </main>

      <footer className="pb-6 text-center text-xs font-medium text-stone-500">
        © {new Date().getFullYear()} KANSUMER. Thanks for your patience.
      </footer>

      <HazardStripe reverse />
    </div>
  );
}
