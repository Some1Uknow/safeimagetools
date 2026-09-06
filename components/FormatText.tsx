"use client";

const FORMAT_TOKEN = /^(?:PNG|JPG|JPEG|WEBP|GIFs?|SVG|BMP|AVIF|TIF|PSD|HEIC|RAW)$/i;
const FORMAT_SPLIT = /(\b(?:PNG|JPG|JPEG|WEBP|GIFs?|SVG|BMP|AVIF|TIF|PSD|HEIC|RAW)\b)/gi;

interface FormatTextProps {
  children: string;
  className?: string;
}

export function FormatText({ children, className }: FormatTextProps) {
  return (
    <span className={className}>
      {children.split(FORMAT_SPLIT).map((part, index) =>
        FORMAT_TOKEN.test(part) ? <strong key={`${part}-${index}`}>{part}</strong> : part,
      )}
    </span>
  );
}
