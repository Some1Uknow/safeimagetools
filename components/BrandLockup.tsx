export function BrandLockup({ placement }: { placement: "header" | "footer" | "auth" }) {
  return (
    <span className="brand-lockup" data-brand-placement={placement} dir="ltr">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" aria-hidden="true">
        <rect width="80" height="80" rx="17" fill="#059669"/>
        <path d="M40 12 L65 23 V40 Q65 57 40 69 Q15 57 15 40 V23Z" fill="white"/>
        <circle cx="32" cy="31" r="4" fill="#059669"/>
        <path d="M23 48 L35 35 L43 43 L50 34 L57 45 L40 57Z" fill="#059669"/>
      </svg>
      <span>SafeImageTools</span>
    </span>
  );
}
