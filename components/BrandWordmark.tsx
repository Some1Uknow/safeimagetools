export function BrandWordmark({ className = "w-36", alt = "SafeImageTools" }: { className?: string; alt?: string }) {
  return <span className={`brand-wordmark ${className}`}>
    <img src="/brand/safeimagetools-wordmark.svg" alt={alt} width="508" height="76" decoding="async" />
  </span>;
}
