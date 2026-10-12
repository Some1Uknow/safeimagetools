/** Storage sizes retain the site's 1024-byte KB convention in every language. */
export function formatFileSize(bytes: number, locale: string): string {
  const unit = bytes < 1024 ? "B" : bytes < 1024 * 1024 ? "KB" : "MB";
  const value = unit === "B" ? bytes : unit === "KB" ? bytes / 1024 : bytes / (1024 * 1024);
  const digits = unit === "B" || value >= 10 ? 0 : 1;
  return `${new Intl.NumberFormat(locale, { maximumFractionDigits: digits, minimumFractionDigits: digits }).format(value)} ${unit}`;
}
