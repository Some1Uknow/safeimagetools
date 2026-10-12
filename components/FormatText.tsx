"use client";
import { useI18n } from "./i18n/I18nProvider";


const FORMAT_TOKEN = /^(?:PNG|JPG|JPEG|WEBP|GIFs?|SVG|BMP|AVIF|TIF|PSD|HEIC|RAW)$/i;
const FORMAT_SPLIT = /(\b(?:PNG|JPG|JPEG|WEBP|GIFs?|SVG|BMP|AVIF|TIF|PSD|HEIC|RAW)\b)/gi;

interface FormatTextProps {
  children: string;
  className?: string;
}

export function FormatText({ children, className }: FormatTextProps) {
  const { tx } = useI18n();

  return (
    <span className={className}>
      {tx(children).split(FORMAT_SPLIT).map((part, index) =>
        FORMAT_TOKEN.test(part) ? <strong key={`${part}-${index}`}>{tx(part)}</strong> : part,
      )}
    </span>
  );
}
