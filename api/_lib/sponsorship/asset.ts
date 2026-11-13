export type SponsorAssetDiagnostic = {
  stage: 'permit_lookup' | 'storage_read';
  reason:
    | 'database_error'
    | 'permit_missing'
    | 'configuration_missing'
    | 'configuration_invalid'
    | 'object_not_found'
    | 'access_denied'
    | 'dns_error'
    | 'network_error'
    | 'provider_error'
    | 'invalid_object'
    | 'unknown_storage_error';
};

type SponsorAssetPermit = { optimizedKey: string };
type StorageError = Error & {
  storageFailureKind?: string;
  Code?: string;
  code?: string;
  $metadata?: { httpStatusCode?: number };
  cause?: { name?: string; code?: string };
};

function storageFailureReason(error: unknown): SponsorAssetDiagnostic['reason'] {
  if (!error || typeof error !== 'object') return 'unknown_storage_error';
  const item = error as StorageError;
  const kind = item.storageFailureKind;
  if ([
    'configuration_missing', 'configuration_invalid', 'object_not_found', 'access_denied',
    'dns_error', 'network_error', 'provider_error', 'invalid_object', 'unknown_storage_error',
  ].includes(String(kind))) return kind as SponsorAssetDiagnostic['reason'];
  const codes = [item.Code, item.code, item.name, item.cause?.name, item.cause?.code]
    .filter((code): code is string => typeof code === 'string')
    .map(code => code.toLowerCase());
  const status = item.$metadata?.httpStatusCode;
  if (codes.some(code => ['nosuchbucket', 'invalidbucketname', 'permanentredirect'].includes(code))) return 'configuration_invalid';
  if (codes.some(code => ['nosuchkey', 'notfound', 'no_such_key'].includes(code)) || status === 404) return 'object_not_found';
  if (codes.some(code => ['accessdenied', 'invalidaccesskeyid', 'signaturedoesnotmatch'].includes(code)) || status === 403) return 'access_denied';
  if (codes.some(code => ['enotfound', 'eai_again', 'eai_fail'].includes(code))) return 'dns_error';
  if (codes.some(code => [
    'econnreset', 'etimedout', 'timeout', 'timeouterror', 'networkingerror', 'aborterror',
    'econnrefused', 'ehostunreach', 'enetunreach', 'epipe', 'econnaborted', 'eproto',
    'und_err_connect_timeout',
  ].includes(code))) return 'network_error';
  if (typeof status === 'number' && status >= 500) return 'provider_error';
  if (codes.some(code => ['image_object_empty', 'image_object_too_large'].includes(code))) return 'invalid_object';
  return 'unknown_storage_error';
}

function report(diagnostic: SponsorAssetDiagnostic, logger: (entry: SponsorAssetDiagnostic) => void): void {
  // Do not attach tokens, campaign IDs, object keys, raw provider errors, or credentials.
  logger(diagnostic);
}

export async function loadSponsorAsset(
  lookupPermit: () => Promise<SponsorAssetPermit | null>,
  readObject: (optimizedKey: string, maxBytes: number) => Promise<Buffer>,
  logger: (entry: SponsorAssetDiagnostic) => void = (entry) => console.error('[sponsor-asset]', entry),
): Promise<Buffer> {
  let permit: SponsorAssetPermit | null;
  try {
    permit = await lookupPermit();
  } catch {
    report({ stage: 'permit_lookup', reason: 'database_error' }, logger);
    throw new Error('sponsorship_unavailable');
  }

  if (!permit) {
    report({ stage: 'permit_lookup', reason: 'permit_missing' }, logger);
    throw new Error('sponsorship_unavailable');
  }

  try {
    return await readObject(permit.optimizedKey, 512 * 1024);
  } catch (error) {
    report({ stage: 'storage_read', reason: storageFailureReason(error) }, logger);
    throw new Error('sponsorship_unavailable');
  }
}
