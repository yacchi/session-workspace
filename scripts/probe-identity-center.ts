#!/usr/bin/env node
import { createHash, createHmac, randomBytes } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";

const stages = ["register", "authorize", "token", "credentials", "s3"];

const usage =
  () => `Probe the AWS IAM Identity Center authorization code flow with PKCE.

Usage:
  pnpm run probe:identity-center -- --region <region> [options]

Options:
  --region <region>           AWS region (required)
  --start-url <url>           IAM Identity Center start URL
  --account-id <12 digits>    AWS account ID (required for credentials and s3)
  --role-name <name>          AWS role name (required for credentials and s3)
  --s3-uri s3://bucket/key    S3 object URI (required for s3)
  --stage <stage>             Cumulative stage: register, authorize, token,
                              credentials, or s3 (default: authorize)
  --help                      Show this usage

Stages run cumulatively. All stages require --start-url. The credentials and s3
stages also require --account-id and --role-name; s3 additionally requires
--s3-uri.

The authorize stage prints a local URL; open it in a browser and sign in. It waits up to
5 minutes for the browser to return.
`;

const parseArgs = (argv) => {
  const options = {
    region: "",
    startUrl: "",
    accountId: "",
    roleName: "",
    s3Uri: "",
    stage: "authorize",
  };
  for (let index = 0; index < argv.length; index += 1) {
    const current = argv[index];
    const next = argv[index + 1];
    if (current === "--") continue;
    if (current === "--help" || current === "-h") {
      process.stdout.write(usage());
      process.exit(0);
    }
    if (
      current === "--region" ||
      current === "--start-url" ||
      current === "--account-id" ||
      current === "--role-name" ||
      current === "--s3-uri" ||
      current === "--stage"
    ) {
      if (!next || next.startsWith("--"))
        throw new Error(`${current} requires a value`);
      const key = {
        "--region": "region",
        "--start-url": "startUrl",
        "--account-id": "accountId",
        "--role-name": "roleName",
        "--s3-uri": "s3Uri",
        "--stage": "stage",
      }[current];
      options[key] = next;
      index += 1;
      continue;
    }
    throw new Error(`Unknown option: ${current}`);
  }
  if (!options.region) throw new Error("--region is required");
  if (!stages.includes(options.stage))
    throw new Error(`--stage must be one of: ${stages.join(", ")}`);
  if (!options.startUrl)
    throw new Error(`--start-url is required for stage ${options.stage}`);
  if (["credentials", "s3"].includes(options.stage)) {
    if (!/^\d{12}$/.test(options.accountId))
      throw new Error("--account-id must contain 12 digits");
    if (!options.roleName) throw new Error("--role-name is required");
  }
  if (options.stage === "s3" && !options.s3Uri)
    throw new Error("--s3-uri is required");
  return options;
};

const secretFields = new Set([
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "clientsecret",
  "secretaccesskey",
  "sessiontoken",
  "code",
  "codeverifier",
  "state",
  "aws_sso_app_session_id",
]);

const redact = (value, field = "") => {
  if (secretFields.has(field.toLowerCase()) && typeof value === "string")
    return `<${value.length} chars>`;
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redact(item, key)]),
    );
  }
  return value;
};

const printResponse = (body, status) => {
  if (status !== 200) {
    process.stderr.write(`${body}\n`);
    return;
  }
  try {
    process.stderr.write(`${JSON.stringify(redact(JSON.parse(body)))}\n`);
  } catch {
    if (body) process.stderr.write(`${body}\n`);
  }
};

const request = async (stage, method, url, init, allowNon200 = false) => {
  const startedAt = Date.now();
  process.stderr.write(`-> ${method} ${url}\n`);
  let response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (stage) {
      throw new Error(
        `${stage} failed: ${method} ${url}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    throw error;
  }
  const body = await response.text();
  process.stderr.write(
    `<- ${response.status} (${Date.now() - startedAt} ms)\n`,
  );
  printResponse(body, response.status);
  if (stage && response.status !== 200 && !allowNon200) {
    throw new Error(
      `${stage} failed: ${method} ${url} returned ${response.status}: ${body}`,
    );
  }
  return { status: response.status, body };
};

const jsonRequest = async (stage, method, url, body, headers = {}) =>
  request(stage, method, url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

const parseJson = (body, stage) => {
  try {
    return JSON.parse(body);
  } catch {
    throw new Error(`${stage} returned invalid JSON`);
  }
};

const authorizeTimeoutMilliseconds = 5 * 60 * 1000;
const base64UrlRandom = () => randomBytes(32).toString("base64url");
const s256 = (verifier) =>
  createHash("sha256").update(verifier).digest("base64url");

const sha256 = (value) => createHash("sha256").update(value).digest("hex");

const hmac = (key, value) => createHmac("sha256", key).update(value).digest();

const runS3 = async (region, s3Uri, credentials) => {
  let parsed;
  try {
    parsed = new URL(s3Uri);
  } catch {
    throw new Error("--s3-uri must be a valid s3://bucket/key URI");
  }
  if (
    parsed.protocol !== "s3:" ||
    !parsed.hostname ||
    !parsed.pathname.slice(1)
  )
    throw new Error("--s3-uri must match s3://bucket/key");

  const bucket = parsed.hostname;
  const key = parsed.pathname.slice(1);
  const host = `${bucket}.s3.${region}.amazonaws.com`;
  const url = `https://${host}/${key
    .split("/")
    .map((part) => encodeURIComponent(part))
    .join("/")}`;
  const now = new Date();
  const amzDate = now
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = "UNSIGNED-PAYLOAD";
  const canonicalHeaders = `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\nx-amz-security-token:${credentials.sessionToken}\n`;
  const signedHeaders =
    "host;x-amz-content-sha256;x-amz-date;x-amz-security-token";
  const canonicalRequest = [
    "GET",
    new URL(url).pathname,
    "",
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join("\n");
  const scope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    sha256(canonicalRequest),
  ].join("\n");
  const signingKey = hmac(
    hmac(
      hmac(hmac(`AWS4${credentials.secretAccessKey}`, dateStamp), region),
      "s3",
    ),
    "aws4_request",
  );
  const signature = hmac(signingKey, stringToSign).toString("hex");
  await request("s3", "GET", url, {
    headers: {
      host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      "x-amz-security-token": credentials.sessionToken,
      authorization: `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
  });
};

const run = async () => {
  let options;
  try {
    options = parseArgs(process.argv.slice(2));
  } catch (error) {
    process.stderr.write(`${error.message}\n\n${usage()}`);
    process.exitCode = 2;
    return;
  }

  const endpoint = `https://oidc.${options.region}.amazonaws.com`;
  let clientId = "";
  let clientSecret = "";
  let accessToken = "";
  let credentials;

  try {
    let awaiting;
    let settleAfterClose = () => {};
    let closeListener = () => {};
    const handle = (request, response) => {
      const baseHeaders = {
        connection: "close",
        "cache-control": "no-store",
      };
      const notFound = () => {
        response.writeHead(404, baseHeaders);
        response.end("");
      };
      if (request.method !== "GET") {
        notFound();
        return;
      }
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      if (!awaiting) {
        notFound();
        return;
      }
      if (url.pathname === "/") {
        response.writeHead(302, {
          ...baseHeaders,
          location: awaiting.authorizeUrl,
        });
        response.end("");
        return;
      }
      if (url.pathname !== "/oauth/callback") {
        notFound();
        return;
      }

      const current = awaiting;
      awaiting = undefined;
      const callbackHeaders = {
        ...baseHeaders,
        "content-type": "text/plain; charset=utf-8",
      };
      if (url.searchParams.get("state") !== current.state) {
        settleAfterClose = () =>
          current.reject(
            new Error("authorize failed: callback state did not match"),
          );
        response.writeHead(400, callbackHeaders);
        response.end("State mismatch. Return to the terminal.", closeListener);
        return;
      }
      const error = url.searchParams.get("error");
      if (error !== null) {
        settleAfterClose = () =>
          current.reject(new Error(`authorize failed: ${error}`));
        response.writeHead(400, callbackHeaders);
        response.end("Sign-in failed. Return to the terminal.", closeListener);
        return;
      }
      const code = url.searchParams.get("code");
      if (!code) {
        settleAfterClose = () =>
          current.reject(
            new Error("authorize failed: callback did not contain code"),
          );
        response.writeHead(400, callbackHeaders);
        response.end("Sign-in failed. Return to the terminal.", closeListener);
        return;
      }
      settleAfterClose = () => current.resolve(code);
      response.writeHead(200, callbackHeaders);
      response.end(
        "Signed in. You can close this tab and return to the terminal.",
        closeListener,
      );
    };
    const server = createServer((request, response) =>
      handle(request, response),
    );
    closeListener = () => {
      if (server.listening) {
        server.close();
      }
      server.closeAllConnections();
      const settle = settleAfterClose;
      settleAfterClose = () => {};
      settle();
    };
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    const { port } = server.address();
    const redirectUri = `http://127.0.0.1:${port}/oauth/callback`;

    if (stages.indexOf(options.stage) >= 0) {
      const response = await jsonRequest(
        "register",
        "POST",
        `${endpoint}/client/register`,
        {
          clientName: "session-workspace-identity-center-probe",
          clientType: "public",
          scopes: ["sso:account:access"],
          grantTypes: ["authorization_code", "refresh_token"],
          redirectUris: [redirectUri],
          issuerUrl: options.startUrl,
        },
      );
      const registration = parseJson(response.body, "register");
      clientId = registration.clientId;
      clientSecret = registration.clientSecret;
      if (!clientId || !clientSecret)
        throw new Error(
          "register response did not contain clientId/clientSecret",
        );
      if (options.stage === "register") return;
    }

    if (stages.indexOf(options.stage) >= 1) {
      const codeVerifier = base64UrlRandom();
      const state = base64UrlRandom();
      const authorizeUrl = `${endpoint}/authorize?${new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        state,
        code_challenge_method: "S256",
        scopes: "sso:account:access",
        code_challenge: s256(codeVerifier),
      })}`;
      process.stderr.write(
        `Open this URL in a browser to sign in: http://127.0.0.1:${port}/\n`,
      );
      const code = await new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          awaiting = undefined;
          clearTimeout(timer);
          reject(new Error("authorize failed: no callback within 300 seconds"));
        }, authorizeTimeoutMilliseconds);
        awaiting = {
          authorizeUrl,
          state,
          resolve: (value) => {
            clearTimeout(timer);
            resolve(value);
          },
          reject: (error) => {
            clearTimeout(timer);
            reject(error);
          },
        };
      });
      process.stderr.write("Authorization code received.\n");
      if (options.stage === "authorize") return;

      const response = await jsonRequest("token", "POST", `${endpoint}/token`, {
        clientId,
        clientSecret,
        grantType: "authorization_code",
        code,
        redirectUri,
        codeVerifier,
      });
      const token = parseJson(response.body, "token");
      accessToken = token.accessToken;
      if (!accessToken)
        throw new Error("token response did not contain accessToken");
      if (options.stage === "token") return;
    }

    if (stages.indexOf(options.stage) >= 3) {
      const url = `${endpoint.replace("https://oidc.", "https://portal.sso.")}/federation/credentials?account_id=${options.accountId}&role_name=${encodeURIComponent(options.roleName)}`;
      const response = await request("credentials", "GET", url, {
        headers: { "x-amz-sso_bearer_token": accessToken },
      });
      credentials = parseJson(response.body, "credentials").roleCredentials;
      if (
        !credentials?.accessKeyId ||
        !credentials.secretAccessKey ||
        !credentials.sessionToken
      )
        throw new Error("credentials response did not contain roleCredentials");
      if (options.stage === "credentials") return;
    }

    await runS3(options.region, options.s3Uri, credentials);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  } finally {
    closeListener();
  }
};

run().catch((error) => {
  process.stderr.write(`${error.message}\n`);
  process.exitCode = 1;
});
