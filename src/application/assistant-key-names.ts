import { SESSION_INI_KEYS } from "../domain/identity-center-from-config";
import { S3_SOURCE_INI_KEYS } from "../domain/s3-configuration";

export const KNOWN_KEY_NAMES: ReadonlySet<string> = new Set([
  "region",
  "output",
  "role_arn",
  "source_profile",
  "credential_source",
  "external_id",
  "mfa_serial",
  "role_session_name",
  "duration_seconds",
  "credential_process",
  "web_identity_token_file",
  "sso_session",
  "sso_account_id",
  "sso_role_name",
  "sso_start_url",
  "sso_region",
  "sso_registration_scopes",
  "login_session",
  "ca_bundle",
  "cli_pager",
  "max_attempts",
  "retry_mode",
  "endpoint_url",
  "aws_access_key_id",
  "aws_secret_access_key",
  "aws_session_token",
  "aws_account_id",
  "aws_account_alias",
  "aws_account_name",
  "role_name",
  "role_name_display",
  "target_role_name",
  "target_region",
  "display_name",
  "color",
  "image",
  "sws_auto_renew",
  "sws_source",
  "sws_priority",
  "sws_tags",
  ...Object.values(S3_SOURCE_INI_KEYS),
  ...Object.values(SESSION_INI_KEYS),
]);

export const splitKeyNames = (
  names: Iterable<string>,
): { known: string[]; otherCount: number } => {
  const known = new Set<string>();
  const other = new Set<string>();
  for (const name of names) {
    (KNOWN_KEY_NAMES.has(name) ? known : other).add(name);
  }
  return { known: [...known].sort(), otherCount: other.size };
};
