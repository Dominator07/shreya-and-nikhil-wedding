export function CoupleMonogram({ className = "" }: { className?: string }) {
  return <svg className={className} viewBox="0 0 64 64" fill="none" aria-hidden="true">
    <circle cx="32" cy="32" r="29" stroke="currentColor" strokeWidth="1" />
    <circle cx="32" cy="32" r="25" stroke="currentColor" strokeWidth=".6" strokeDasharray="1.2 2.4" />
    <path d="M32 7c2.4 4.4 4.6 6.6 9 9-4.4 2.4-6.6 4.6-9 9-2.4-4.4-4.6-6.6-9-9 4.4-2.4 6.6-4.6 9-9Z" stroke="currentColor" strokeWidth=".9" />
    <text x="13" y="46" fill="currentColor" fontFamily="Georgia,serif" fontSize="26" fontStyle="italic">S</text>
    <text x="25" y="47" fill="currentColor" fontFamily="Georgia,serif" fontSize="12">&amp;</text>
    <text x="38" y="46" fill="currentColor" fontFamily="Georgia,serif" fontSize="26" fontStyle="italic">N</text>
  </svg>;
}
