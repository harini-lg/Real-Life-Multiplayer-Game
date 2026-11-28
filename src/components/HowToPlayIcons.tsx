export function StepIllustration({ step }: { step: number }) {
  switch (step) {
    case 1:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="12" y="12" width="40" height="40" rx="10" fill="#121942" stroke="#00E5FF" strokeWidth="2.5" />
          <circle cx="24" cy="24" r="3.5" fill="#00E5FF" />
          <circle cx="40" cy="40" r="3.5" fill="#00E5FF" />
          <circle cx="32" cy="32" r="3.5" fill="#9B5CFF" />
          <path d="M52 16 L58 10 M10 52 L16 46" stroke="#FF8A24" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 2:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="10" y="10" width="44" height="44" rx="10" fill="#1B1340" stroke="#FF8A24" strokeWidth="2.8" />
          <circle cx="23" cy="21" r="3.6" fill="#FF8A24" />
          <circle cx="41" cy="21" r="3.6" fill="#FF8A24" />
          <circle cx="23" cy="32" r="3.6" fill="#FF8A24" />
          <circle cx="41" cy="32" r="3.6" fill="#FF8A24" />
          <circle cx="23" cy="43" r="3.6" fill="#FF8A24" />
          <circle cx="41" cy="43" r="3.6" fill="#FF8A24" />
        </svg>
      );
    case 3:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="32" cy="21" r="10" fill="#151E4A" stroke="#00E5FF" strokeWidth="2.5" />
          <rect x="20" y="34" width="24" height="18" rx="6" fill="#151E4A" stroke="#9B5CFF" strokeWidth="2.5" />
          <path d="M27 21 H30 M34 21 H37" stroke="#00E5FF" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M12 36 L19 36 M45 36 L52 36" stroke="#FF8A24" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
    case 4:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="32" cy="17" r="9" fill="#00E5FF" fillOpacity="0.2" stroke="#00E5FF" strokeWidth="2.5" />
          <rect x="21" y="28" width="22" height="16" rx="5" fill="#9B5CFF" fillOpacity="0.25" stroke="#9B5CFF" strokeWidth="2.5" />
          <path d="M25 44 V56 M39 44 V56 M14 31 L21 31 M43 31 L50 31" stroke="#00E5FF" strokeWidth="2.8" strokeLinecap="round" />
        </svg>
      );
    case 5:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none" aria-hidden="true">
          <rect x="12" y="24" width="32" height="14" rx="5" fill="#151E4A" stroke="#FF8A24" strokeWidth="2.5" />
          <rect x="44" y="27" width="10" height="8" rx="2" fill="#00E5FF" />
          <path d="M18 38 L15 50 H23 L26 38" fill="#9B5CFF" />
          <circle cx="28" cy="18" r="6" fill="#FF8A24" fillOpacity="0.3" stroke="#FF8A24" strokeWidth="2.2" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 64" className="w-12 h-12" fill="none" aria-hidden="true">
          <circle cx="32" cy="32" r="20" stroke="#00E5FF" strokeWidth="2.5" strokeDasharray="5 4" />
          <circle cx="32" cy="32" r="10" fill="#FF8A24" fillOpacity="0.3" stroke="#FF8A24" strokeWidth="2.5" />
          <path d="M32 8 V16 M32 48 V56 M8 32 H16 M48 32 H56" stroke="#9B5CFF" strokeWidth="2.5" strokeLinecap="round" />
        </svg>
      );
  }
}

export function BrandLogoSvg() {
  return (
    <svg viewBox="0 0 36 36" className="w-8 h-8 shrink-0" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="32" height="32" rx="9" fill="#11173A" stroke="#00E5FF" strokeWidth="2" />
      <path d="M11 11 H25 L19 18 L25 25 H11 L17 18 Z" fill="#9B5CFF" fillOpacity="0.35" stroke="#FF8A24" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="18" cy="18" r="3" fill="#00E5FF" />
    </svg>
  );
}
