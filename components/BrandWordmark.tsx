export function BrandWordmark({ className = "w-36", alt = "iLoveIMG" }: { className?: string; alt?: string }) {
  return <span className={`brand-wordmark ${className}`}>
    <img src="/brand/iluvimage-wordmark.png" alt={alt} width="320" height="101" decoding="async" />
  </span>;
}
