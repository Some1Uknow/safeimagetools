const SENSITIVE_PROPERTY = /(?:^|_)(?:email|filename|file_name|image_data|image_bytes|image_content|file_contents|bytes|width|height|control_value|target_kb|pixels|blob)(?:$|_)/i;

export function allowedAnalyticsKey(key: string) {
  return !SENSITIVE_PROPERTY.test(key);
}
