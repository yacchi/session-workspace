import type { ProviderTemporaryCredentials } from "../domain/configuration-provider";

export interface SigV4CryptoGateway {
  sha256(value: Uint8Array): Promise<Uint8Array>;
  hmac(key: Uint8Array, value: Uint8Array): Promise<Uint8Array>;
}

export class WebCryptoSigV4Gateway implements SigV4CryptoGateway {
  constructor(private readonly subtle: SubtleCrypto = crypto.subtle) {}

  async sha256(value: Uint8Array): Promise<Uint8Array> {
    return new Uint8Array(
      await this.subtle.digest("SHA-256", Uint8Array.from(value).buffer),
    );
  }

  async hmac(key: Uint8Array, value: Uint8Array): Promise<Uint8Array> {
    const cryptoKey = await this.subtle.importKey(
      "raw",
      Uint8Array.from(key).buffer,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    return new Uint8Array(
      await this.subtle.sign("HMAC", cryptoKey, Uint8Array.from(value).buffer),
    );
  }
}

export interface SignedS3Get {
  url: string;
  headers: Readonly<Record<string, string>>;
  canonicalRequest: string;
  stringToSign: string;
  signedHeaders: string;
}

const encoder = new TextEncoder();
const bytes = (value: string): Uint8Array => encoder.encode(value);
export const hex = (value: Uint8Array): string =>
  [...value].map((byte) => byte.toString(16).padStart(2, "0")).join("");

const awsDate = (now: Date): { date: string; timestamp: string } => {
  const timestamp = now
    .toISOString()
    .replace(/[:-]|\.\d{3}/g, "")
    .replace(/\.\d+/, "");
  return { date: timestamp.slice(0, 8), timestamp };
};

const canonicalQuery = (url: URL): string =>
  [...url.searchParams.entries()]
    .map(([key, value]) => [
      encodeURIComponent(key).replace(
        /[!'()*]/g,
        (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
      encodeURIComponent(value).replace(
        /[!'()*]/g,
        (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
      ),
    ])
    .sort(([leftKey, leftValue], [rightKey, rightValue]) =>
      leftKey === rightKey
        ? leftValue.localeCompare(rightValue)
        : leftKey.localeCompare(rightKey),
    )
    .map(([key, value]) => `${key}=${value}`)
    .join("&");

export const signS3Get = async (
  input: {
    url: URL;
    region: string;
    credentials: Pick<
      ProviderTemporaryCredentials,
      "accessKeyId" | "secretAccessKey" | "sessionToken"
    >;
    now: Date;
    ifNoneMatch?: string;
    expectedBucketOwner?: string;
  },
  cryptoGateway: SigV4CryptoGateway = new WebCryptoSigV4Gateway(),
): Promise<SignedS3Get> => {
  if (
    input.url.protocol !== "https:" ||
    input.url.username ||
    input.url.password ||
    !input.credentials.accessKeyId ||
    !input.credentials.secretAccessKey ||
    !input.credentials.sessionToken ||
    input.credentials.accessKeyId.trim() !== input.credentials.accessKeyId ||
    input.credentials.secretAccessKey.trim() !==
      input.credentials.secretAccessKey ||
    input.credentials.sessionToken.trim() !== input.credentials.sessionToken
  )
    throw new Error("Invalid signing endpoint");
  const { date, timestamp } = awsDate(input.now);
  const emptyPayloadHash = hex(await cryptoGateway.sha256(bytes("")));
  const canonicalHeaders: Record<string, string> = {
    host: input.url.host.toLowerCase(),
    "x-amz-content-sha256": emptyPayloadHash,
    "x-amz-date": timestamp,
    "x-amz-security-token": input.credentials.sessionToken,
  };
  if (input.ifNoneMatch !== undefined)
    canonicalHeaders["if-none-match"] = input.ifNoneMatch.trim();
  if (input.expectedBucketOwner !== undefined)
    canonicalHeaders["x-amz-expected-bucket-owner"] =
      input.expectedBucketOwner.trim();
  const headerNames = Object.keys(canonicalHeaders).sort();
  const signedHeaders = headerNames.join(";");
  const canonicalHeaderBlock = `${headerNames
    .map((name) => `${name}:${canonicalHeaders[name].replace(/\s+/g, " ")}`)
    .join("\n")}\n`;
  const canonicalRequest = [
    "GET",
    input.url.pathname,
    canonicalQuery(input.url),
    canonicalHeaderBlock,
    signedHeaders,
    emptyPayloadHash,
  ].join("\n");
  const scope = `${date}/${input.region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    timestamp,
    scope,
    hex(await cryptoGateway.sha256(bytes(canonicalRequest))),
  ].join("\n");
  const dateKey = await cryptoGateway.hmac(
    bytes(`AWS4${input.credentials.secretAccessKey}`),
    bytes(date),
  );
  const regionKey = await cryptoGateway.hmac(dateKey, bytes(input.region));
  const serviceKey = await cryptoGateway.hmac(regionKey, bytes("s3"));
  const signingKey = await cryptoGateway.hmac(
    serviceKey,
    bytes("aws4_request"),
  );
  const signature = hex(
    await cryptoGateway.hmac(signingKey, bytes(stringToSign)),
  );
  const authorization =
    `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const headers: Record<string, string> = {
    authorization,
    "x-amz-content-sha256": emptyPayloadHash,
    "x-amz-date": timestamp,
    "x-amz-security-token": input.credentials.sessionToken,
  };
  if (input.ifNoneMatch !== undefined)
    headers["if-none-match"] = input.ifNoneMatch;
  if (input.expectedBucketOwner !== undefined)
    headers["x-amz-expected-bucket-owner"] = input.expectedBucketOwner;
  return {
    url: input.url.href,
    headers,
    canonicalRequest,
    stringToSign,
    signedHeaders,
  };
};

export const signStsPost = async (
  input: {
    region: string;
    credentials: {
      accessKeyId: string;
      secretAccessKey: string;
      sessionToken: string;
    };
    url: URL;
    body: string;
    now: Date;
  },
  cryptoGateway: SigV4CryptoGateway = new WebCryptoSigV4Gateway(),
): Promise<{ url: string; headers: Record<string, string> }> => {
  if (
    input.url.protocol !== "https:" ||
    input.url.username ||
    input.url.password ||
    !input.credentials.accessKeyId ||
    !input.credentials.secretAccessKey ||
    !input.credentials.sessionToken
  )
    throw new Error("Invalid signing endpoint");
  const { date, timestamp } = awsDate(input.now);
  const payloadHash = hex(await cryptoGateway.sha256(bytes(input.body)));
  const contentType = "application/x-www-form-urlencoded; charset=utf-8";
  const canonicalHeaders: Record<string, string> = {
    "content-type": contentType,
    host: input.url.host.toLowerCase(),
    "x-amz-date": timestamp,
    "x-amz-security-token": input.credentials.sessionToken,
  };
  const headerNames = Object.keys(canonicalHeaders).sort();
  const signedHeaders = headerNames.join(";");
  const canonicalRequest = [
    "POST",
    input.url.pathname,
    canonicalQuery(input.url),
    `${headerNames
      .map((name) => `${name}:${canonicalHeaders[name].replace(/\s+/g, " ")}`)
      .join("\n")}\n`,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${date}/${input.region}/sts/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    timestamp,
    scope,
    hex(await cryptoGateway.sha256(bytes(canonicalRequest))),
  ].join("\n");
  const dateKey = await cryptoGateway.hmac(
    bytes(`AWS4${input.credentials.secretAccessKey}`),
    bytes(date),
  );
  const regionKey = await cryptoGateway.hmac(dateKey, bytes(input.region));
  const serviceKey = await cryptoGateway.hmac(regionKey, bytes("sts"));
  const signingKey = await cryptoGateway.hmac(
    serviceKey,
    bytes("aws4_request"),
  );
  const signature = hex(
    await cryptoGateway.hmac(signingKey, bytes(stringToSign)),
  );
  return {
    url: input.url.href,
    headers: {
      authorization:
        `AWS4-HMAC-SHA256 Credential=${input.credentials.accessKeyId}/${scope}, ` +
        `SignedHeaders=${signedHeaders}, Signature=${signature}`,
      "content-type": contentType,
      "x-amz-date": timestamp,
      "x-amz-security-token": input.credentials.sessionToken,
    },
  };
};
