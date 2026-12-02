export function WalletMascot({ className = '' }: { className?: string }) {
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 120 100" className={className}>
      <rect x="10" y="22" width="92" height="68" rx="22" fill="#EEE7FC" stroke="#231B2C" strokeWidth="4" />
      <path d="M10 44h72a10 10 0 0 1 10 10v8a10 10 0 0 1-10 10H10" fill="#FFFEFA" stroke="#231B2C" strokeWidth="4" />
      <circle cx="78" cy="58" r="5" fill="#231B2C" />
      <circle cx="38" cy="62" r="4" fill="#231B2C" />
      <circle cx="56" cy="62" r="4" fill="#231B2C" />
      <path d="M40 74q9 7 18 0" fill="none" stroke="#231B2C" strokeWidth="4" strokeLinecap="round" />
      <path d="M52 22c-6-12 2-18 8-18" fill="none" stroke="#231B2C" strokeWidth="4" strokeLinecap="round" />
    </svg>
  );
}
