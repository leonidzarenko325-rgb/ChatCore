
const VERSION = "0.4.0";

const ACCESS_TOKEN_TTL = 15 * 60;
const REFRESH_TOKEN_TTL = 30 * 24 * 60 * 60;
const PASSWORD_ITERATIONS = 100000;

const MAX_BODY_SIZE = 16384;
const MAX_MESSAGE_LENGTH = 8000;
const MAX_GROUP_MEMBERS = 50;
const EMAIL_CODE_TTL = 15 * 60;
const EMAIL_CODE_MAX_ATTEMPTS = 5;

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods":
    "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400"
};

const PRIVACY_DEFAULTS = {
  online_visibility: "everyone",
  last_seen_visibility: "everyone",
  avatar_visibility: "everyone",
  bio_visibility: "everyone",
  message_permissions: "everyone"
};

const PRIVACY_FIELDS = new Set(
  Object.keys(PRIVACY_DEFAULTS)
);

const PRIVACY_VALUES = new Set([
  "everyone",
  "contacts",
  "nobody"
]);

// ============================================================
// RESPONSE AND GENERAL HELPERS
// ============================================================

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...CORS_HEADERS,
      ...extraHeaders
    }
  });
}

function errorResponse(message, status = 400) {
  return json({
    success: false,
    error: message
  }, status);
}

function unauthorized() {
  return errorResponse("Unauthorized", 401);
}

function notFound(message = "Resource not found") {
  return errorResponse(message, 404);
}

function hasChanges(result) {
  return Number(result?.meta?.changes || 0) > 0;
}

function logError(context, error) {
  console.error(`${context}:`, {
    name: error?.name,
    message: error?.message
  });
}

function isValidString(value, min, max) {
  return (
    typeof value === "string" &&
    value.trim().length >= min &&
    value.trim().length <= max
  );
}

function isValidId(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= 128 &&
    !/[\u0000-\u001f]/.test(value)
  );
}

function decodePathId(value) {
  try {
    const decoded = decodeURIComponent(value);
    return isValidId(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

function getClientDevice(request, body = {}) {
  const userAgent = request.headers.get("User-Agent") || "";

  const deviceName = isValidString(body.device_name, 1, 100)
    ? body.device_name.trim()
    : userAgent.slice(0, 100) || "Unknown device";

  const platform = isValidString(body.platform, 1, 40)
    ? body.platform.trim().toLowerCase()
    : "unknown";

  return {
    deviceName,
    platform
  };
}

// Read JSON without first buffering an unlimited request body.
async function readBody(request, maximum = MAX_BODY_SIZE) {
  const contentLength = Number(
    request.headers.get("Content-Length") || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > maximum
  ) {
    throw new Error("BODY_TOO_LARGE");
  }

  if (!request.body) {
    throw new Error("EMPTY_BODY");
  }

  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) break;

      total += value.byteLength;

      if (total > maximum) {
        await reader.cancel();
        throw new Error("BODY_TOO_LARGE");
      }

      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;

  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = decoder.decode(merged);
  const body = JSON.parse(text);

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    throw new Error("INVALID_BODY");
  }

  return body;
}

function parseLimit(value, fallback = 50, maximum = 100) {
  const parsed = Number(value);

  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, maximum);
}

// ============================================================
// ENCODING AND CRYPTOGRAPHY
// ============================================================

function base64url(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function decodeBase64url(value) {
  if (
    typeof value !== "string" ||
    !/^[A-Za-z0-9_-]+$/.test(value)
  ) {
    throw new Error("INVALID_BASE64URL");
  }

  const normalized = value
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  const padded = normalized +
    "=".repeat((4 - normalized.length % 4) % 4);

  return Uint8Array.from(
    atob(padded),
    character => character.charCodeAt(0)
  );
}

function randomToken(bytes = 32) {
  return base64url(
    crypto.getRandomValues(new Uint8Array(bytes))
  );
}

function randomNumericCode() {
  const max = 1000000;
  const range = 0x100000000; // 2^32
  const limit = Math.floor(range / max) * max;

  let value;
  do {
    value = crypto.getRandomValues(
      new Uint32Array(1)
    )[0];
  } while (value >= limit);

  return String(value % max).padStart(6, "0");
}

async function sha256(value) {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    encoder.encode(value)
  );

  return Array.from(new Uint8Array(hash))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

function constantTimeEqual(a, b) {
  if (
    !(a instanceof Uint8Array) ||
    !(b instanceof Uint8Array) ||
    a.length !== b.length
  ) {
    return false;
  }

  let difference = 0;

  for (let i = 0; i < a.length; i++) {
    difference |= a[i] ^ b[i];
  }

  return difference === 0;
}

async function hashEmailCode(userId, code, env) {
  if (
    typeof env.EMAIL_CODE_SECRET !== "string" ||
    encoder.encode(env.EMAIL_CODE_SECRET).length < 32
  ) {
    throw new Error("EMAIL_CODE_SECRET_NOT_CONFIGURED");
  }

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(env.EMAIL_CODE_SECRET),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(`${userId}:${code}`)
  );

  return Array.from(new Uint8Array(signature))
    .map(byte => byte.toString(16).padStart(2, "0"))
    .join("");
}

// ============================================================
// PASSWORD HASHING
// ============================================================

async function hashPassword(password) {
  const salt = crypto.getRandomValues(
    new Uint8Array(16)
  );

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );

  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt,
      iterations: PASSWORD_ITERATIONS,
      hash: "SHA-256"
    },
    key,
    256
  );

  return [
    "pbkdf2",
    PASSWORD_ITERATIONS,
    base64url(salt),
    base64url(new Uint8Array(derived))
  ].join("$");
}

async function verifyPassword(password, stored) {
  try {
    if (
      typeof password !== "string" ||
      typeof stored !== "string" ||
      stored.length > 256
    ) {
      return false;
    }

    const parts = stored.split("$");

    if (parts.length !== 4) return false;

    const [
      algorithm,
      iterationsValue,
      saltValue,
      hashValue
    ] = parts;

    if (
      algorithm !== "pbkdf2" ||
      !/^\d+$/.test(iterationsValue)
    ) {
      return false;
    }

    const iterations = Number(iterationsValue);

    if (
      !Number.isSafeInteger(iterations) ||
      iterations < 10000 ||
      iterations > PASSWORD_ITERATIONS
    ) {
      return false;
    }

    const salt = decodeBase64url(saltValue);
    const expectedHash = decodeBase64url(hashValue);

    if (
      salt.length !== 16 ||
      expectedHash.length !== 32
    ) {
      return false;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(password),
      "PBKDF2",
      false,
      ["deriveBits"]
    );

    const derived = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt,
        iterations,
        hash: "SHA-256"
      },
      key,
      256
    );

    return constantTimeEqual(
      new Uint8Array(derived),
      expectedHash
    );
  } catch {
    return false;
  }
}

// ============================================================
// JWT
// ============================================================

async function signAccessToken(payload, secret) {
  const header = base64url(
    encoder.encode(JSON.stringify({
      alg: "HS256",
      typ: "JWT"
    }))
  );

  const body = base64url(
    encoder.encode(JSON.stringify(payload))
  );

  const message = `${header}.${body}`;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    {
      name: "HMAC",
      hash: "SHA-256"
    },
    false,
    ["sign"]
  );

  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(message)
  );

  return `${message}.${base64url(
    new Uint8Array(signature)
  )}`;
}

async function verifyAccessToken(token, secret) {
  try {
    if (
      typeof token !== "string" ||
      token.length > 4096
    ) {
      return null;
    }

    const parts = token.split(".");

    if (parts.length !== 3) return null;

    const [header, body, signature] = parts;

    const parsedHeader = JSON.parse(
      decoder.decode(decodeBase64url(header))
    );

    if (
      parsedHeader.alg !== "HS256" ||
      parsedHeader.typ !== "JWT"
    ) {
      return null;
    }

    const key = await crypto.subtle.importKey(
      "raw",
      encoder.encode(secret),
      {
        name: "HMAC",
        hash: "SHA-256"
      },
      false,
      ["verify"]
    );

    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      decodeBase64url(signature),
      encoder.encode(`${header}.${body}`)
    );

    if (!valid) return null;

    const payload = JSON.parse(
      decoder.decode(decodeBase64url(body))
    );

    const now = Math.floor(Date.now() / 1000);

    if (
      typeof payload.sub !== "string" ||
      typeof payload.sid !== "string" ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= now
    ) {
      return null;
    }

    return payload;
  } catch {
    return null;
  }
}

// ============================================================
// AUTHENTICATION AND SESSIONS
// ============================================================

async function prepareSession(userId, env) {
  const sessionId = crypto.randomUUID();
  const refreshToken = randomToken();
  const refreshHash = await sha256(refreshToken);

  const expiresAt = new Date(
    Date.now() + REFRESH_TOKEN_TTL * 1000
  ).toISOString();

  const now = Math.floor(Date.now() / 1000);

  const accessToken = await signAccessToken({
    sub: userId,
    sid: sessionId,
    iat: now,
    exp: now + ACCESS_TOKEN_TTL
  }, env.JWT_SECRET);

  return {
    sessionId,
    refreshToken,
    refreshHash,
    expiresAt,
    accessToken
  };
}

function formatTokens(session) {
  return {
    access_token: session.accessToken,
    refresh_token: session.refreshToken,
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_TTL
  };
}

async function createUserSession(
  env,
  userId,
  request,
  body = {}
) {
  const session = await prepareSession(userId, env);
  const device = getClientDevice(request, body);

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO Sessions (
        id,
        user_id,
        token_hash,
        expires_at
      )
      VALUES (?, ?, ?, ?)
    `).bind(
      session.sessionId,
      userId,
      session.refreshHash,
      session.expiresAt
    ),

    env.DB.prepare(`
      INSERT INTO Devices (
        id,
        user_id,
        device_name,
        platform,
        session_id,
        last_seen_at
      )
      VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
    `).bind(
      crypto.randomUUID(),
      userId,
      device.deviceName,
      device.platform,
      session.sessionId
    )
  ]);

  return session;
}

async function getAuth(request, env) {
  const authorization = request.headers.get("Authorization");

  if (!authorization?.startsWith("Bearer ")) {
    return null;
  }

  const token = authorization.slice(7);
  const payload = await verifyAccessToken(
    token,
    env.JWT_SECRET
  );

  if (!payload) return null;

  const session = await env.DB
    .prepare(`
      SELECT id, user_id, expires_at
      FROM Sessions
      WHERE id = ? AND user_id = ?
    `)
    .bind(payload.sid, payload.sub)
    .first();

  const expiration = Date.parse(session?.expires_at);

  if (
    !session ||
    !Number.isFinite(expiration) ||
    expiration <= Date.now()
  ) {
    return null;
  }

  return {
    userId: payload.sub,
    sessionId: payload.sid
  };
}

// ============================================================
// EMAIL PROVIDER ADAPTER
// ============================================================

function getEmailProviderConfig(env) {
  const secretValid =
    typeof env.EMAIL_CODE_SECRET === "string" &&
    encoder.encode(env.EMAIL_CODE_SECRET).length >= 32;

  if (!secretValid) return null;

  // Resend is the preferred provider. Keep the legacy generic adapter
  // available so existing deployments do not need to migrate immediately.
  if (typeof env.RESEND_API_KEY === "string" && env.RESEND_API_KEY.length > 0) {
    return {
      type: "resend",
      url: "https://api.resend.com/emails",
      apiKey: env.RESEND_API_KEY,
      from: env.RESEND_FROM || env.EMAIL_FROM || "ChatCore <onboarding@resend.dev>"
    };
  }

  if (
    typeof env.EMAIL_API_URL === "string" && env.EMAIL_API_URL.length > 0 &&
    typeof env.EMAIL_API_KEY === "string" && env.EMAIL_API_KEY.length > 0 &&
    typeof env.EMAIL_FROM === "string" && env.EMAIL_FROM.length > 0
  ) {
    return {
      type: "generic",
      url: env.EMAIL_API_URL,
      apiKey: env.EMAIL_API_KEY,
      from: env.EMAIL_FROM
    };
  }

  return null;
}

function isEmailConfigured(env) {
  return getEmailProviderConfig(env) !== null;
}

async function sendTransactionalEmail(
  env,
  recipient,
  subject,
  html,
  text
) {
  const provider = getEmailProviderConfig(env);

  if (!provider) {
    throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  }

  const response = await fetch(provider.url, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${provider.apiKey}`,
      "Content-Type": "application/json",
      "Idempotency-Key": crypto.randomUUID()
    },
    body: JSON.stringify({
      from: provider.from,
      to: [recipient],
      subject,
      html,
      text
    })
  });

  if (!response.ok) {
    throw new Error(`${provider.type.toUpperCase()}_EMAIL_ERROR_${response.status}`);
  }
}

async function createAndSendEmailCode(
  env,
  userId,
  email,
  type = "verification"
) {
  if (!isEmailConfigured(env)) {
    throw new Error("EMAIL_PROVIDER_NOT_CONFIGURED");
  }

  const code = randomNumericCode();
  const codeHash = await hashEmailCode(
    userId,
    code,
    env
  );

  const codeId = crypto.randomUUID();

  const expiresAt = new Date(
    Date.now() + EMAIL_CODE_TTL * 1000
  ).toISOString();

  if (type === "verification") {
    await env.DB
      .prepare(`
        DELETE FROM EmailVerificationCodes
        WHERE user_id = ? AND verified_at IS NULL
      `)
      .bind(userId)
      .run();

    await env.DB
      .prepare(`
        INSERT INTO EmailVerificationCodes (
          id,
          user_id,
          code_hash,
          expires_at
        )
        VALUES (?, ?, ?, ?)
      `)
      .bind(
        codeId,
        userId,
        codeHash,
        expiresAt
      )
      .run();
  } else {
    await env.DB
      .prepare(`
        DELETE FROM PasswordResetCodes
        WHERE user_id = ? AND used_at IS NULL
      `)
      .bind(userId)
      .run();

    await env.DB
      .prepare(`
        INSERT INTO PasswordResetCodes (
          id,
          user_id,
          code_hash,
          expires_at
        )
        VALUES (?, ?, ?, ?)
      `)
      .bind(
        codeId,
        userId,
        codeHash,
        expiresAt
      )
      .run();
  }

  const subject = type === "verification"
    ? "ChatCore — email verification"
    : "ChatCore — password reset";

  const title = type === "verification"
    ? "Confirm your email"
    : "Reset your password";

  const text =
    `${title}\n\nYour code: ${code}\n\n` +
    "The code expires in 15 minutes.";

  const html = `
    <!doctype html>
    <html>
      <body style="font-family:Arial,sans-serif">
        <h2>${title}</h2>
        <p>Your ChatCore verification code:</p>
        <div style="font-size:28px;font-weight:bold;letter-spacing:6px">
          ${code}
        </div>
        <p>This code expires in 15 minutes.</p>
        <p>If you did not request this, you can ignore this email.</p>
      </body>
    </html>
  `;

  try {
    await sendTransactionalEmail(
      env,
      email,
      subject,
      html,
      text
    );
  } catch (error) {
    if (type === "verification") {
      await env.DB
        .prepare(`
          DELETE FROM EmailVerificationCodes
          WHERE id = ?
        `)
        .bind(codeId)
        .run();
    } else {
      await env.DB
        .prepare(`
          DELETE FROM PasswordResetCodes
          WHERE id = ?
        `)
        .bind(codeId)
        .run();
    }

    throw error;
  }
}

// ============================================================
// USER HELPERS
// ============================================================

async function getUserProfile(env, userId) {
  return await env.DB
    .prepare(`
      SELECT
        Users.id,
        Users.username,
        Users.email,
        Users.email_verified_at,
        Users.created_at,
        UserProfiles.display_name,
        UserProfiles.avatar_url,
        UserProfiles.bio
      FROM Users
      LEFT JOIN UserProfiles
        ON UserProfiles.user_id = Users.id
      WHERE Users.id = ?
    `)
    .bind(userId)
    .first();
}

async function resolveUserReference(env, body) {
  const hasId = typeof body.user_id === "string";
  const hasUsername = typeof body.username === "string";

  if (hasId === hasUsername) {
    return {
      user: null,
      error: "Provide either user_id or username"
    };
  }

  if (hasId) {
    const userId = body.user_id.trim();

    if (!isValidId(userId)) {
      return {
        user: null,
        error: "Invalid user_id"
      };
    }

    const user = await env.DB
      .prepare(`
        SELECT id, username
        FROM Users
        WHERE id = ?
      `)
      .bind(userId)
      .first();

    return {
      user,
      error: user ? null : "User not found"
    };
  }

  const username = body.username.trim().toLowerCase();

  if (!/^[a-z0-9_]{3,24}$/.test(username)) {
    return {
      user: null,
      error: "Invalid username"
    };
  }

  const user = await env.DB
    .prepare(`
      SELECT id, username
      FROM Users
      WHERE username = ?
    `)
    .bind(username)
    .first();

  return {
    user,
    error: user ? null : "User not found"
  };
}

async function areUsersBlocked(env, firstUserId, secondUserId) {
  const result = await env.DB
    .prepare(`
      SELECT 1
      FROM Blocks
      WHERE
        (user_id = ? AND blocked_user_id = ?)
        OR
        (user_id = ? AND blocked_user_id = ?)
      LIMIT 1
    `)
    .bind(
      firstUserId,
      secondUserId,
      secondUserId,
      firstUserId
    )
    .first();

  return Boolean(result);
}

async function areContacts(env, firstUserId, secondUserId) {
  const result = await env.DB
    .prepare(`
      SELECT 1
      FROM Contacts
      WHERE user_id = ? AND contact_id = ?
      LIMIT 1
    `)
    .bind(firstUserId, secondUserId)
    .first();

  return Boolean(result);
}

async function canMessageUser(env, senderId, receiverId) {
  if (await areUsersBlocked(env, senderId, receiverId)) {
    return false;
  }

  const privacy = await env.DB
    .prepare(`
      SELECT message_permissions
      FROM UserPrivacy
      WHERE user_id = ?
    `)
    .bind(receiverId)
    .first();

  const setting =
    privacy?.message_permissions || "everyone";

  if (setting === "nobody") return false;

  if (setting === "contacts") {
    return await areContacts(
      env,
      receiverId,
      senderId
    );
  }

  return true;
}

async function isChatMember(env, chatId, userId) {
  const result = await env.DB
    .prepare(`
      SELECT 1
      FROM ChatMembers
      WHERE chat_id = ? AND user_id = ?
      LIMIT 1
    `)
    .bind(chatId, userId)
    .first();

  return Boolean(result);
}

async function getChatRole(env, chatId, userId) {
  const result = await env.DB
    .prepare(`
      SELECT role
      FROM ChatMembers
      WHERE chat_id = ? AND user_id = ?
    `)
    .bind(chatId, userId)
    .first();

  return result?.role || null;
}

async function getMessageChatForMember(
  env,
  messageId,
  userId
) {
  return await env.DB
    .prepare(`
      SELECT Messages.chat_id
      FROM Messages
      INNER JOIN ChatMembers
        ON ChatMembers.chat_id = Messages.chat_id
      WHERE Messages.id = ?
        AND ChatMembers.user_id = ?
      LIMIT 1
    `)
    .bind(messageId, userId)
    .first();
}

// ============================================================
// REALTIME EVENT HELPER
// ============================================================

async function publishChatEvent(env, chatId, event) {
  if (!env.CHAT_ROOMS || !env.REALTIME_INTERNAL_SECRET) {
    return;
  }

  try {
    const id = env.CHAT_ROOMS.idFromName(chatId);
    const stub = env.CHAT_ROOMS.get(id);

    await stub.fetch(
      "https://chatcore.internal/broadcast",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-ChatCore-Internal-Secret":
            env.REALTIME_INTERNAL_SECRET
        },
        body: JSON.stringify(event)
      }
    );
  } catch (error) {
    logError("Realtime broadcast failed", error);
  }
}

// ============================================================
// AUTH: REGISTRATION
// ============================================================

async function handleRegister(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const username = String(body.username || "")
    .trim()
    .toLowerCase();

  const email = String(body.email || "")
    .trim()
    .toLowerCase();

  const password = body.password;
  const displayName = String(
    body.display_name || ""
  ).trim();

  if (
    !/^[a-z0-9_]{3,24}$/.test(username) ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128 ||
    displayName.length > 50
  ) {
    return errorResponse(
      "Invalid registration data",
      400
    );
  }

  try {
    const existing = await env.DB
      .prepare(`
        SELECT id
        FROM Users
        WHERE username = ? OR email = ?
      `)
      .bind(username, email)
      .first();

    if (existing) {
      return errorResponse(
        "Username or email already exists",
        409
      );
    }

    const userId = crypto.randomUUID();
    const passwordHash = await hashPassword(password);

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO Users (
          id,
          username,
          email,
          password_hash
        )
        VALUES (?, ?, ?, ?)
      `).bind(
        userId,
        username,
        email,
        passwordHash
      ),

      env.DB.prepare(`
        INSERT INTO UserProfiles (
          user_id,
          display_name
        )
        VALUES (?, ?)
      `).bind(
        userId,
        displayName || username
      ),

      env.DB.prepare(`
        INSERT INTO UserPrivacy (user_id)
        VALUES (?)
      `).bind(userId)
    ]);

    // Email verification is optional. If a provider is configured, send a
    // verification code in the background of the registration flow; delivery
    // failure must never prevent account creation or sign-in.
    let verificationEmailSent = false;
    if (isEmailConfigured(env)) {
      try {
        await createAndSendEmailCode(
          env,
          userId,
          email,
          "verification"
        );
        verificationEmailSent = true;
      } catch (error) {
        logError("Optional registration verification email failed", error);
      }
    }

    const session = await createUserSession(
      env,
      userId,
      request,
      body
    );

    return json({
      success: true,
      message: verificationEmailSent
        ? "Account created. Email verification is optional."
        : "Account created successfully. Email verification is optional.",
      email_verification_required: false,
      email_verification_sent: verificationEmailSent,
      user: {
        id: userId,
        username,
        email,
        display_name: displayName || username,
        email_verified: false
      },
      tokens: formatTokens(session)
    }, 201);

  } catch (error) {
    logError("Registration failed", error);

    if (
      String(error?.message || "")
        .includes("UNIQUE constraint failed")
    ) {
      return errorResponse(
        "Username or email already exists",
        409
      );
    }

    return errorResponse(
      "Registration failed",
      500
    );
  }
}

// ============================================================
// AUTH: VERIFY EMAIL
// ============================================================

async function handleVerifyEmail(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const email = String(body.email || "")
    .trim()
    .toLowerCase();

  const code = String(body.code || "").trim();

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^\d{6}$/.test(code)
  ) {
    return errorResponse(
      "Email and six-digit code are required",
      400
    );
  }

  try {
    const user = await env.DB
      .prepare(`
        SELECT id, username, email, email_verified_at
        FROM Users
        WHERE email = ?
      `)
      .bind(email)
      .first();

    if (!user) {
      return errorResponse(
        "Invalid or expired verification code",
        400
      );
    }

    if (user.email_verified_at) {
      return json({
        success: true,
        message: "Email is already verified"
      });
    }

    const verification = await env.DB
      .prepare(`
        SELECT id, code_hash, expires_at, attempts
        FROM EmailVerificationCodes
        WHERE user_id = ?
          AND verified_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .bind(user.id)
      .first();

    if (
      !verification ||
      Date.parse(verification.expires_at) <= Date.now() ||
      Number(verification.attempts) >= EMAIL_CODE_MAX_ATTEMPTS
    ) {
      return errorResponse(
        "Invalid or expired verification code",
        400
      );
    }

    const actualHash = await hashEmailCode(
      user.id,
      code,
      env
    );

    if (!constantTimeEqual(
      encoder.encode(actualHash),
      encoder.encode(verification.code_hash)
    )) {
      await env.DB
        .prepare(`
          UPDATE EmailVerificationCodes
          SET attempts = attempts + 1
          WHERE id = ?
        `)
        .bind(verification.id)
        .run();

      return errorResponse(
        "Invalid or expired verification code",
        400
      );
    }

    await env.DB.batch([
      env.DB.prepare(`
        UPDATE Users
        SET email_verified_at = CURRENT_TIMESTAMP
        WHERE id = ? AND email_verified_at IS NULL
      `).bind(user.id),

      env.DB.prepare(`
        UPDATE EmailVerificationCodes
        SET verified_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(verification.id)
    ]);

    const session = await createUserSession(
      env,
      user.id,
      request,
      body
    );

    return json({
      success: true,
      message: "Email verified successfully",
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      },
      tokens: formatTokens(session)
    });

  } catch (error) {
    logError("Email verification failed", error);
    return errorResponse(
      "Email verification failed",
      500
    );
  }
}

// ============================================================
// AUTH: RESEND VERIFICATION
// ============================================================

async function handleResendVerification(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const email = String(body.email || "")
    .trim()
    .toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse("Invalid email", 400);
  }

  try {
    const user = await env.DB
      .prepare(`
        SELECT id, email_verified_at
        FROM Users
        WHERE email = ?
      `)
      .bind(email)
      .first();

    if (!user || user.email_verified_at) {
      return json({
        success: true,
        message: "If the account requires verification, a code will be sent."
      });
    }

    await createAndSendEmailCode(
      env,
      user.id,
      email,
      "verification"
    );

    return json({
      success: true,
      message: "Verification code sent"
    });

  } catch (error) {
    logError("Resend verification failed", error);

    return errorResponse(
      "Could not send verification code",
      502
    );
  }
}

// ============================================================
// AUTH: LOGIN
// ============================================================

async function handleLogin(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const loginValue =
    typeof body.login === "string" ? body.login :
    typeof body.username === "string" ? body.username :
    typeof body.email === "string" ? body.email :
    typeof body.identifier === "string" ? body.identifier :
    "";

  const login = loginValue.trim().toLowerCase();
  const password = body.password;

  if (
    !login ||
    login.length > 254 ||
    typeof password !== "string" ||
    password.length < 1 ||
    password.length > 128
  ) {
    return errorResponse(
      "Invalid credentials",
      400
    );
  }

  try {
    const user = await env.DB
      .prepare(`
        SELECT
          id,
          username,
          email,
          password_hash,
          email_verified_at
        FROM Users
        WHERE username = ? OR email = ?
      `)
      .bind(login, login)
      .first();

    if (
      !user ||
      !(await verifyPassword(password, user.password_hash))
    ) {
      return errorResponse(
        "Invalid login or password",
        401
      );
    }

    // Unverified email addresses are allowed to sign in. Email verification
    // remains an optional account-security step.
    const session = await createUserSession(
      env,
      user.id,
      request,
      body
    );

    return json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email
      },
      tokens: formatTokens(session)
    });

  } catch (error) {
    logError("Login failed", error);
    return errorResponse("Login failed", 500);
  }
}

// ============================================================
// AUTH: REFRESH
// ============================================================

async function handleRefresh(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const refreshToken = body.refresh_token;

  if (
    typeof refreshToken !== "string" ||
    refreshToken.length < 20 ||
    refreshToken.length > 200
  ) {
    return errorResponse(
      "Invalid refresh token",
      400
    );
  }

  try {
    const oldHash = await sha256(refreshToken);

    const session = await env.DB
      .prepare(`
        SELECT id, user_id, expires_at
        FROM Sessions
        WHERE token_hash = ?
      `)
      .bind(oldHash)
      .first();

    const expiration = Date.parse(session?.expires_at);

    if (
      !session ||
      !Number.isFinite(expiration) ||
      expiration <= Date.now()
    ) {
      return errorResponse(
        "Refresh token expired or invalid",
        401
      );
    }

    const newRefreshToken = randomToken();
    const newHash = await sha256(newRefreshToken);

    const newExpiresAt = new Date(
      Date.now() + REFRESH_TOKEN_TTL * 1000
    ).toISOString();

    const now = Math.floor(Date.now() / 1000);

    const accessToken = await signAccessToken({
      sub: session.user_id,
      sid: session.id,
      iat: now,
      exp: now + ACCESS_TOKEN_TTL
    }, env.JWT_SECRET);

    const updated = await env.DB
      .prepare(`
        UPDATE Sessions
        SET token_hash = ?, expires_at = ?
        WHERE id = ? AND token_hash = ?
      `)
      .bind(
        newHash,
        newExpiresAt,
        session.id,
        oldHash
      )
      .run();

    if (!hasChanges(updated)) {
      return errorResponse(
        "Refresh token already used",
        401
      );
    }

    await env.DB
      .prepare(`
        UPDATE Devices
        SET last_seen_at = CURRENT_TIMESTAMP
        WHERE session_id = ?
      `)
      .bind(session.id)
      .run();

    return json({
      success: true,
      tokens: {
        access_token: accessToken,
        refresh_token: newRefreshToken,
        token_type: "Bearer",
        expires_in: ACCESS_TOKEN_TTL
      }
    });

  } catch (error) {
    logError("Refresh failed", error);
    return errorResponse(
      "Token refresh failed",
      500
    );
  }
}

// ============================================================
// AUTH: LOGOUT
// ============================================================

async function handleLogout(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM Sessions
      WHERE id = ? AND user_id = ?
    `).bind(auth.sessionId, auth.userId),

    env.DB.prepare(`
      DELETE FROM Devices
      WHERE session_id = ? AND user_id = ?
    `).bind(auth.sessionId, auth.userId)
  ]);

  return json({
    success: true,
    message: "Logged out successfully"
  });
}

// ============================================================
// AUTH: PASSWORD RESET
// ============================================================

async function handleForgotPassword(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const email = String(body.email || "")
    .trim()
    .toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse("Invalid email", 400);
  }

  try {
    const user = await env.DB
      .prepare(`
        SELECT id, email
        FROM Users
        WHERE email = ? AND email_verified_at IS NOT NULL
      `)
      .bind(email)
      .first();

    if (user) {
      await createAndSendEmailCode(
        env,
        user.id,
        user.email,
        "password_reset"
      );
    }

    return json({
      success: true,
      message: "If the account exists, reset instructions will be sent."
    });

  } catch (error) {
    logError("Password reset request failed", error);

    return errorResponse(
      "Password reset service is unavailable",
      503
    );
  }
}

async function handleResetPassword(request, env) {
  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const email = String(body.email || "")
    .trim()
    .toLowerCase();

  const code = String(body.code || "").trim();
  const newPassword = body.new_password;

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !/^\d{6}$/.test(code) ||
    typeof newPassword !== "string" ||
    newPassword.length < 10 ||
    newPassword.length > 128
  ) {
    return errorResponse(
      "Invalid password reset data",
      400
    );
  }

  try {
    const user = await env.DB
      .prepare(`
        SELECT id
        FROM Users
        WHERE email = ?
      `)
      .bind(email)
      .first();

    if (!user) {
      return errorResponse(
        "Invalid or expired reset code",
        400
      );
    }

    const reset = await env.DB
      .prepare(`
        SELECT id, code_hash, expires_at, attempts
        FROM PasswordResetCodes
        WHERE user_id = ? AND used_at IS NULL
        ORDER BY created_at DESC
        LIMIT 1
      `)
      .bind(user.id)
      .first();

    if (
      !reset ||
      Date.parse(reset.expires_at) <= Date.now() ||
      Number(reset.attempts) >= EMAIL_CODE_MAX_ATTEMPTS
    ) {
      return errorResponse(
        "Invalid or expired reset code",
        400
      );
    }

    const actualHash = await hashEmailCode(
      user.id,
      code,
      env
    );

    if (
      !constantTimeEqual(
        encoder.encode(actualHash),
        encoder.encode(reset.code_hash)
      )
    ) {
      await env.DB
        .prepare(`
          UPDATE PasswordResetCodes
          SET attempts = attempts + 1
          WHERE id = ?
        `)
        .bind(reset.id)
        .run();

      return errorResponse(
        "Invalid or expired reset code",
        400
      );
    }

    const passwordHash = await hashPassword(newPassword);

    await env.DB.batch([
      env.DB.prepare(`
        UPDATE Users
        SET password_hash = ?
        WHERE id = ?
      `).bind(passwordHash, user.id),

      env.DB.prepare(`
        UPDATE PasswordResetCodes
        SET used_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(reset.id),

      env.DB.prepare(`
        DELETE FROM Sessions
        WHERE user_id = ?
      `).bind(user.id),

      env.DB.prepare(`
        DELETE FROM Devices
        WHERE user_id = ?
      `).bind(user.id)
    ]);

    return json({
      success: true,
      message: "Password changed. Please sign in again."
    });

  } catch (error) {
    logError("Password reset failed", error);
    return errorResponse(
      "Could not reset password",
      500
    );
  }
}

// ============================================================
// CURRENT USER AND PROFILE
// ============================================================

async function handleMe(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const user = await getUserProfile(env, auth.userId);

  if (!user) return notFound("User not found");

  return json({
    success: true,
    user
  });
}

async function handleUpdateProfile(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const allowed = [
    "display_name",
    "bio",
    "avatar_url"
  ];

  const fields = Object.keys(body);

  if (
    fields.length === 0 ||
    fields.some(field => !allowed.includes(field))
  ) {
    return errorResponse(
      "Invalid profile fields",
      400
    );
  }

  const columns = [];
  const values = [];

  if (Object.hasOwn(body, "display_name")) {
    if (!isValidString(body.display_name, 1, 50)) {
      return errorResponse(
        "display_name must contain 1-50 characters",
        400
      );
    }

    columns.push("display_name");
    values.push(body.display_name.trim());
  }

  if (Object.hasOwn(body, "bio")) {
    if (
      body.bio !== null &&
      typeof body.bio !== "string"
    ) {
      return errorResponse("Invalid bio", 400);
    }

    if (
      typeof body.bio === "string" &&
      body.bio.length > 500
    ) {
      return errorResponse(
        "Bio must not exceed 500 characters",
        400
      );
    }

    columns.push("bio");
    values.push(body.bio);
  }

  if (Object.hasOwn(body, "avatar_url")) {
    let avatarUrl = body.avatar_url;

    if (avatarUrl !== null) {
      if (
        typeof avatarUrl !== "string" ||
        avatarUrl.length > 2048
      ) {
        return errorResponse(
          "Invalid avatar URL",
          400
        );
      }

      try {
        const parsed = new URL(avatarUrl);

        if (
          parsed.protocol !== "https:" ||
          parsed.username ||
          parsed.password
        ) {
          throw new Error("INVALID_URL");
        }

        avatarUrl = parsed.toString();
      } catch {
        return errorResponse(
          "Avatar URL must be a valid HTTPS URL",
          400
        );
      }
    }

    columns.push("avatar_url");
    values.push(avatarUrl);
  }

  try {
    const insertColumns = ["user_id", ...columns];
    const placeholders = insertColumns.map(() => "?").join(", ");
    const updates = columns
      .map(column => `${column} = excluded.${column}`)
      .join(", ");

    await env.DB
      .prepare(`
        INSERT INTO UserProfiles (${insertColumns.join(", ")})
        VALUES (${placeholders})
        ON CONFLICT(user_id)
        DO UPDATE SET ${updates}
      `)
      .bind(auth.userId, ...values)
      .run();

    return json({
      success: true,
      user: await getUserProfile(env, auth.userId)
    });

  } catch (error) {
    logError("Profile update failed", error);
    return errorResponse(
      "Profile update failed",
      500
    );
  }
}

// ============================================================
// PRIVACY SETTINGS
// ============================================================

async function handleGetPrivacy(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const privacy = await env.DB
    .prepare(`
      SELECT
        online_visibility,
        last_seen_visibility,
        avatar_visibility,
        bio_visibility,
        message_permissions
      FROM UserPrivacy
      WHERE user_id = ?
    `)
    .bind(auth.userId)
    .first();

  return json({
    success: true,
    privacy: {
      ...PRIVACY_DEFAULTS,
      ...(privacy || {})
    }
  });
}

async function handleUpdatePrivacy(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const fields = Object.keys(body);

  if (
    fields.length === 0 ||
    fields.some(field => !PRIVACY_FIELDS.has(field))
  ) {
    return errorResponse(
      "Invalid privacy fields",
      400
    );
  }

  for (const field of fields) {
    if (
      typeof body[field] !== "string" ||
      !PRIVACY_VALUES.has(body[field])
    ) {
      return errorResponse(
        `${field} must be everyone, contacts or nobody`,
        400
      );
    }
  }

  const columns = fields;
  const placeholders = [
    "?",
    ...columns.map(() => "?")
  ].join(", ");

  const updates = columns
    .map(column => `${column} = excluded.${column}`)
    .join(", ");

  await env.DB
    .prepare(`
      INSERT INTO UserPrivacy (
        user_id,
        ${columns.join(", ")}
      )
      VALUES (${placeholders})
      ON CONFLICT(user_id)
      DO UPDATE SET ${updates}
    `)
    .bind(auth.userId, ...fields.map(field => body[field]))
    .run();

  return await handleGetPrivacy(request, env);
}

// ============================================================
// USER SEARCH
// ============================================================

async function handleUserSearch(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const url = new URL(request.url);
  const query = (
    url.searchParams.get("q") || ""
  ).trim().toLowerCase();

  if (query.length < 2 || query.length > 32) {
    return errorResponse(
      "Search query must contain 2-32 characters",
      400
    );
  }

  try {
    const result = await env.DB
      .prepare(`
        SELECT
          Users.id,
          Users.username,
          UserProfiles.display_name,
          CASE
            WHEN COALESCE(
              UserPrivacy.avatar_visibility,
              'everyone'
            ) = 'everyone'
            OR (
              COALESCE(
                UserPrivacy.avatar_visibility,
                'everyone'
              ) = 'contacts'
              AND EXISTS (
                SELECT 1
                FROM Contacts
                WHERE Contacts.user_id = Users.id
                  AND Contacts.contact_id = ?
              )
            )
            THEN UserProfiles.avatar_url
            ELSE NULL
          END AS avatar_url,
          CASE
            WHEN COALESCE(
              UserPrivacy.bio_visibility,
              'everyone'
            ) = 'everyone'
            OR (
              COALESCE(
                UserPrivacy.bio_visibility,
                'everyone'
              ) = 'contacts'
              AND EXISTS (
                SELECT 1
                FROM Contacts
                WHERE Contacts.user_id = Users.id
                  AND Contacts.contact_id = ?
              )
            )
            THEN UserProfiles.bio
            ELSE NULL
          END AS bio
        FROM Users
        LEFT JOIN UserProfiles
          ON UserProfiles.user_id = Users.id
        LEFT JOIN UserPrivacy
          ON UserPrivacy.user_id = Users.id
        WHERE Users.id != ?
          AND (
            instr(LOWER(Users.username), ?) > 0
            OR instr(
              LOWER(COALESCE(UserProfiles.display_name, '')),
              ?
            ) > 0
          )
          AND NOT EXISTS (
            SELECT 1
            FROM Blocks
            WHERE
              (
                Blocks.user_id = Users.id
                AND Blocks.blocked_user_id = ?
              )
              OR (
                Blocks.user_id = ?
                AND Blocks.blocked_user_id = Users.id
              )
          )
        ORDER BY Users.username
        LIMIT 20
      `)
      .bind(
        auth.userId,
        auth.userId,
        auth.userId,
        query,
        query,
        auth.userId,
        auth.userId
      )
      .all();

    return json({
      success: true,
      query,
      count: result.results.length,
      users: result.results
    });

  } catch (error) {
    logError("User search failed", error);
    return errorResponse(
      "User search failed",
      500
    );
  }
}

// ============================================================
// CONTACTS AND FRIEND REQUESTS
// ============================================================

async function handleContactsList(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const result = await env.DB
    .prepare(`
      SELECT
        Users.id,
        Users.username,
        UserProfiles.display_name,
        CASE
          WHEN COALESCE(
            UserPrivacy.avatar_visibility,
            'everyone'
          ) = 'everyone'
          OR (
            COALESCE(
              UserPrivacy.avatar_visibility,
              'everyone'
            ) = 'contacts'
            AND EXISTS (
              SELECT 1
              FROM Contacts AS C2
              WHERE C2.user_id = Users.id
                AND C2.contact_id = ?
            )
          )
          THEN UserProfiles.avatar_url
          ELSE NULL
        END AS avatar_url,
        CASE
          WHEN COALESCE(
            UserPrivacy.bio_visibility,
            'everyone'
          ) = 'everyone'
          OR (
            COALESCE(
              UserPrivacy.bio_visibility,
              'everyone'
            ) = 'contacts'
            AND EXISTS (
              SELECT 1
              FROM Contacts AS C3
              WHERE C3.user_id = Users.id
                AND C3.contact_id = ?
            )
          )
          THEN UserProfiles.bio
          ELSE NULL
        END AS bio,
        Contacts.created_at AS added_at
      FROM Contacts
      INNER JOIN Users
        ON Users.id = Contacts.contact_id
      LEFT JOIN UserProfiles
        ON UserProfiles.user_id = Users.id
      LEFT JOIN UserPrivacy
        ON UserPrivacy.user_id = Users.id
      WHERE Contacts.user_id = ?
      ORDER BY Contacts.created_at DESC
      LIMIT 200
    `)
    .bind(auth.userId, auth.userId, auth.userId)
    .all();

  return json({
    success: true,
    count: result.results.length,
    contacts: result.results
  });
}

async function handleDeprecatedAddContact(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  return json({
    success: false,
    error: "Direct contact creation is disabled",
    message:
      "Send a friend request using POST /api/v1/friend-requests"
  }, 410);
}

async function handleRemoveContact(request, env, contactId) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const result = await env.DB
    .prepare(`
      DELETE FROM Contacts
      WHERE
        (user_id = ? AND contact_id = ?)
        OR
        (user_id = ? AND contact_id = ?)
    `)
    .bind(
      auth.userId,
      contactId,
      contactId,
      auth.userId
    )
    .run();

  if (!hasChanges(result)) {
    return notFound("Contact not found");
  }

  return json({
    success: true,
    message: "Contact removed"
  });
}

async function handleFriendRequestsList(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const url = new URL(request.url);
  const direction = (
    url.searchParams.get("direction") || "incoming"
  ).toLowerCase();

  if (!["incoming", "outgoing", "all"].includes(direction)) {
    return errorResponse(
      "Invalid direction",
      400
    );
  }

  let condition;
  let values;

  if (direction === "incoming") {
    condition = "FriendRequests.receiver_id = ?";
    values = [auth.userId];
  } else if (direction === "outgoing") {
    condition = "FriendRequests.sender_id = ?";
    values = [auth.userId];
  } else {
    condition =
      "(FriendRequests.receiver_id = ? OR FriendRequests.sender_id = ?)";
    values = [auth.userId, auth.userId];
  }

  const result = await env.DB
    .prepare(`
      SELECT
        FriendRequests.id,
        FriendRequests.sender_id,
        FriendRequests.receiver_id,
        FriendRequests.status,
        FriendRequests.created_at,
        CASE
          WHEN FriendRequests.receiver_id = ?
          THEN 'incoming'
          ELSE 'outgoing'
        END AS direction,
        Users.username,
        UserProfiles.display_name
      FROM FriendRequests
      INNER JOIN Users
        ON Users.id = CASE
          WHEN FriendRequests.sender_id = ?
          THEN FriendRequests.receiver_id
          ELSE FriendRequests.sender_id
        END
      LEFT JOIN UserProfiles
        ON UserProfiles.user_id = Users.id
      WHERE FriendRequests.status = 'pending'
        AND ${condition}
      ORDER BY FriendRequests.created_at DESC
      LIMIT 100
    `)
    .bind(auth.userId, auth.userId, ...values)
    .all();

  return json({
    success: true,
    direction,
    count: result.results.length,
    requests: result.results
  });
}

async function handleCreateFriendRequest(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  try {
    const resolved = await resolveUserReference(env, body);

    if (!resolved.user) {
      return notFound(resolved.error);
    }

    const target = resolved.user;

    if (target.id === auth.userId) {
      return errorResponse(
        "You cannot send a friend request to yourself",
        400
      );
    }

    if (await areUsersBlocked(env, auth.userId, target.id)) {
      return errorResponse(
        "Friend request is not allowed",
        403
      );
    }

    const existingContact = await areContacts(
      env,
      auth.userId,
      target.id
    );

    if (existingContact) {
      return errorResponse(
        "Users are already contacts",
        409
      );
    }

    const existing = await env.DB
      .prepare(`
        SELECT id, sender_id, receiver_id
        FROM FriendRequests
        WHERE status = 'pending'
          AND (
            (sender_id = ? AND receiver_id = ?)
            OR
            (sender_id = ? AND receiver_id = ?)
          )
        LIMIT 1
      `)
      .bind(
        auth.userId,
        target.id,
        target.id,
        auth.userId
      )
      .first();

    if (existing) {
      return errorResponse(
        "A pending friend request already exists",
        409
      );
    }

    const requestId = crypto.randomUUID();

    await env.DB
      .prepare(`
        INSERT INTO FriendRequests (
          id,
          sender_id,
          receiver_id,
          status
        )
        VALUES (?, ?, ?, 'pending')
      `)
      .bind(
        requestId,
        auth.userId,
        target.id
      )
      .run();

    return json({
      success: true,
      message: "Friend request sent",
      request: {
        id: requestId,
        sender_id: auth.userId,
        receiver_id: target.id,
        status: "pending"
      }
    }, 201);

  } catch (error) {
    logError("Create friend request failed", error);
    return errorResponse(
      "Could not send friend request",
      500
    );
  }
}

async function handleFriendRequestAction(
  request,
  env,
  requestId,
  action
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const friendRequest = await env.DB
    .prepare(`
      SELECT id, sender_id, receiver_id, status
      FROM FriendRequests
      WHERE id = ?
    `)
    .bind(requestId)
    .first();

  if (!friendRequest) {
    return notFound("Friend request not found");
  }

  if (friendRequest.status !== "pending") {
    return errorResponse(
      "Friend request is no longer pending",
      409
    );
  }

  if (action === "cancel") {
    if (friendRequest.sender_id !== auth.userId) {
      return notFound("Friend request not found");
    }

    const result = await env.DB
      .prepare(`
        UPDATE FriendRequests
        SET status = 'cancelled',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND sender_id = ?
          AND status = 'pending'
      `)
      .bind(requestId, auth.userId)
      .run();

    return hasChanges(result)
      ? json({ success: true, message: "Request cancelled" })
      : errorResponse("Request is no longer pending", 409);
  }

  if (action === "reject") {
    if (friendRequest.receiver_id !== auth.userId) {
      return notFound("Friend request not found");
    }

    const result = await env.DB
      .prepare(`
        UPDATE FriendRequests
        SET status = 'rejected',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND receiver_id = ?
          AND status = 'pending'
      `)
      .bind(requestId, auth.userId)
      .run();

    return hasChanges(result)
      ? json({ success: true, message: "Request rejected" })
      : errorResponse("Request is no longer pending", 409);
  }

  if (action === "accept") {
    if (friendRequest.receiver_id !== auth.userId) {
      return notFound("Friend request not found");
    }

    const blocked = await areUsersBlocked(
      env,
      friendRequest.sender_id,
      friendRequest.receiver_id
    );

    if (blocked) {
      return errorResponse(
        "This request cannot be accepted",
        403
      );
    }

    const result = await env.DB.batch([
      env.DB.prepare(`
        UPDATE FriendRequests
        SET status = 'accepted',
            updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
          AND receiver_id = ?
          AND status = 'pending'
      `).bind(requestId, auth.userId),

      env.DB.prepare(`
        INSERT OR IGNORE INTO Contacts (
          user_id,
          contact_id
        )
        SELECT sender_id, receiver_id
        FROM FriendRequests
        WHERE id = ? AND status = 'accepted'
      `).bind(requestId),

      env.DB.prepare(`
        INSERT OR IGNORE INTO Contacts (
          user_id,
          contact_id
        )
        SELECT receiver_id, sender_id
        FROM FriendRequests
        WHERE id = ? AND status = 'accepted'
      `).bind(requestId)
    ]);

    if (!hasChanges(result[0])) {
      return errorResponse(
        "Request is no longer pending",
        409
      );
    }

    return json({
      success: true,
      message: "Friend request accepted"
    });
  }

  return errorResponse(
    "Unsupported friend request action",
    400
  );
}

// ============================================================
// BLOCK LIST
// ============================================================

async function handleBlocksList(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const result = await env.DB
    .prepare(`
      SELECT
        Users.id,
        Users.username,
        UserProfiles.display_name,
        Blocks.created_at AS blocked_at
      FROM Blocks
      INNER JOIN Users
        ON Users.id = Blocks.blocked_user_id
      LEFT JOIN UserProfiles
        ON UserProfiles.user_id = Users.id
      WHERE Blocks.user_id = ?
      ORDER BY Blocks.created_at DESC
      LIMIT 200
    `)
    .bind(auth.userId)
    .all();

  return json({
    success: true,
    count: result.results.length,
    blocks: result.results
  });
}

async function handleAddBlock(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const resolved = await resolveUserReference(env, body);

  if (!resolved.user) {
    return notFound(resolved.error);
  }

  const target = resolved.user;

  if (target.id === auth.userId) {
    return errorResponse(
      "You cannot block yourself",
      400
    );
  }

  try {
    await env.DB.batch([
      env.DB.prepare(`
        INSERT OR IGNORE INTO Blocks (
          user_id,
          blocked_user_id
        )
        VALUES (?, ?)
      `).bind(auth.userId, target.id),

      env.DB.prepare(`
        DELETE FROM Contacts
        WHERE
          (user_id = ? AND contact_id = ?)
          OR
          (user_id = ? AND contact_id = ?)
      `).bind(
        auth.userId,
        target.id,
        target.id,
        auth.userId
      ),

      env.DB.prepare(`
        UPDATE FriendRequests
        SET status = 'cancelled',
            updated_at = CURRENT_TIMESTAMP
        WHERE status = 'pending'
          AND (
            (sender_id = ? AND receiver_id = ?)
            OR
            (sender_id = ? AND receiver_id = ?)
          )
      `).bind(
        auth.userId,
        target.id,
        target.id,
        auth.userId
      )
    ]);

    return json({
      success: true,
      message: "User blocked"
    }, 201);

  } catch (error) {
    logError("Add block failed", error);
    return errorResponse(
      "Could not block user",
      500
    );
  }
}

async function handleRemoveBlock(request, env, blockedUserId) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const result = await env.DB
    .prepare(`
      DELETE FROM Blocks
      WHERE user_id = ? AND blocked_user_id = ?
    `)
    .bind(auth.userId, blockedUserId)
    .run();

  if (!hasChanges(result)) {
    return notFound("Blocked user not found");
  }

  return json({
    success: true,
    message: "User unblocked"
  });
}

// ============================================================
// CHAT LIST AND DETAILS
// ============================================================

async function handleChatsList(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const result = await env.DB
    .prepare(`
      SELECT
        Chats.id,
        Chats.chat_type,
        Chats.title,
        Chats.created_by,
        Chats.created_at,
        Chats.updated_at,
        (
          SELECT COUNT(*)
          FROM ChatMembers AS CM
          WHERE CM.chat_id = Chats.id
        ) AS member_count,
        LastMessage.id AS last_message_id,
        LastMessage.sender_id AS last_message_sender_id,
        LastMessage.message_type AS last_message_type,
        CASE
          WHEN LastMessage.deleted_at IS NOT NULL
          THEN NULL
          ELSE LastMessage.content
        END AS last_message_content,
        LastMessage.created_at AS last_message_at
      FROM ChatMembers
      INNER JOIN Chats
        ON Chats.id = ChatMembers.chat_id
      LEFT JOIN Messages AS LastMessage
        ON LastMessage.id = (
          SELECT M.id
          FROM Messages AS M
          WHERE M.chat_id = Chats.id
          ORDER BY M.created_at DESC, M.id DESC
          LIMIT 1
        )
      WHERE ChatMembers.user_id = ?
      ORDER BY
        COALESCE(Chats.updated_at, Chats.created_at) DESC
      LIMIT 200
    `)
    .bind(auth.userId)
    .all();

  return json({
    success: true,
    count: result.results.length,
    chats: result.results
  });
}

async function handleChatDetails(request, env, chatId) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  if (!(await isChatMember(env, chatId, auth.userId))) {
    return notFound("Chat not found");
  }

  const chat = await env.DB
    .prepare(`
      SELECT
        id,
        chat_type,
        title,
        created_by,
        created_at,
        updated_at
      FROM Chats
      WHERE id = ?
    `)
    .bind(chatId)
    .first();

  if (!chat) return notFound("Chat not found");

  const members = await env.DB
    .prepare(`
      SELECT
        Users.id,
        Users.username,
        UserProfiles.display_name,
        UserProfiles.avatar_url,
        ChatMembers.role,
        ChatMembers.joined_at
      FROM ChatMembers
      INNER JOIN Users
        ON Users.id = ChatMembers.user_id
      LEFT JOIN UserProfiles
        ON UserProfiles.user_id = Users.id
      WHERE ChatMembers.chat_id = ?
      ORDER BY
        CASE ChatMembers.role
          WHEN 'owner' THEN 0
          WHEN 'admin' THEN 1
          ELSE 2
        END,
        ChatMembers.joined_at
    `)
    .bind(chatId)
    .all();

  return json({
    success: true,
    chat,
    members: members.results
  });
}

// ============================================================
// CREATE PRIVATE CHAT
// ============================================================

async function handleCreatePrivateChat(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const resolved = await resolveUserReference(env, body);

  if (!resolved.user) {
    return notFound(resolved.error);
  }

  const target = resolved.user;

  if (target.id === auth.userId) {
    return errorResponse(
      "You cannot create a private chat with yourself",
      400
    );
  }

  if (!(await canMessageUser(env, auth.userId, target.id))) {
    return errorResponse(
      "This user does not accept messages from you",
      403
    );
  }

  try {
    const existing = await env.DB
      .prepare(`
        SELECT Chats.id
        FROM Chats
        WHERE Chats.chat_type = 'private'
          AND EXISTS (
            SELECT 1
            FROM ChatMembers
            WHERE ChatMembers.chat_id = Chats.id
              AND ChatMembers.user_id = ?
          )
          AND EXISTS (
            SELECT 1
            FROM ChatMembers
            WHERE ChatMembers.chat_id = Chats.id
              AND ChatMembers.user_id = ?
          )
          AND (
            SELECT COUNT(*)
            FROM ChatMembers
            WHERE ChatMembers.chat_id = Chats.id
          ) = 2
        LIMIT 1
      `)
      .bind(auth.userId, target.id)
      .first();

    if (existing) {
      return json({
        success: true,
        created: false,
        chat_id: existing.id
      });
    }

    const chatId = crypto.randomUUID();

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO Chats (
          id,
          chat_type,
          created_by,
          updated_at
        )
        VALUES (?, 'private', ?, CURRENT_TIMESTAMP)
      `).bind(chatId, auth.userId),

      env.DB.prepare(`
        INSERT INTO ChatMembers (
          chat_id,
          user_id,
          role
        )
        VALUES (?, ?, 'member')
      `).bind(chatId, auth.userId),

      env.DB.prepare(`
        INSERT INTO ChatMembers (
          chat_id,
          user_id,
          role
        )
        VALUES (?, ?, 'member')
      `).bind(chatId, target.id)
    ]);

    return json({
      success: true,
      created: true,
      chat_id: chatId
    }, 201);

  } catch (error) {
    logError("Create private chat failed", error);
    return errorResponse(
      "Could not create private chat",
      500
    );
  }
}

// ============================================================
// CREATE GROUP CHAT
// ============================================================

async function handleCreateGroupChat(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const title = String(body.title || "").trim();
  const requestedMembers = body.member_ids;

  if (
    !isValidString(title, 1, 80) ||
    !Array.isArray(requestedMembers) ||
    requestedMembers.length > MAX_GROUP_MEMBERS - 1
  ) {
    return errorResponse(
      "Invalid group chat data",
      400
    );
  }

  const memberIds = [
    ...new Set(
      requestedMembers.filter(id => isValidId(id))
    )
  ].filter(id => id !== auth.userId);

  if (memberIds.length !== requestedMembers.length) {
    return errorResponse(
      "Invalid or duplicate member IDs",
      400
    );
  }

  try {
    for (const userId of memberIds) {
      const user = await env.DB
        .prepare("SELECT id FROM Users WHERE id = ?")
        .bind(userId)
        .first();

      if (!user) {
        return errorResponse(
          `User not found: ${userId}`,
          404
        );
      }

      if (!(await canMessageUser(env, auth.userId, userId))) {
        return errorResponse(
          "One or more users cannot be added to this group",
          403
        );
      }
    }

    const chatId = crypto.randomUUID();

    const statements = [
      env.DB.prepare(`
        INSERT INTO Chats (
          id,
          chat_type,
          title,
          created_by,
          updated_at
        )
        VALUES (?, 'group', ?, ?, CURRENT_TIMESTAMP)
      `).bind(chatId, title, auth.userId),

      env.DB.prepare(`
        INSERT INTO ChatMembers (
          chat_id,
          user_id,
          role
        )
        VALUES (?, ?, 'owner')
      `).bind(chatId, auth.userId)
    ];

    for (const userId of memberIds) {
      statements.push(
        env.DB.prepare(`
          INSERT INTO ChatMembers (
            chat_id,
            user_id,
            role
          )
          VALUES (?, ?, 'member')
        `).bind(chatId, userId)
      );
    }

    await env.DB.batch(statements);

    return json({
      success: true,
      chat_id: chatId,
      title,
      member_count: memberIds.length + 1
    }, 201);

  } catch (error) {
    logError("Create group chat failed", error);
    return errorResponse(
      "Could not create group chat",
      500
    );
  }
}

// ============================================================
// GROUP MEMBERS
// ============================================================

async function handleAddChatMember(
  request,
  env,
  chatId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const role = await getChatRole(
    env,
    chatId,
    auth.userId
  );

  if (!["owner", "admin"].includes(role)) {
    return errorResponse(
      "Only group administrators can add members",
      403
    );
  }

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const resolved = await resolveUserReference(env, body);

  if (!resolved.user) {
    return notFound(resolved.error);
  }

  const target = resolved.user;

  const chat = await env.DB
    .prepare(`
      SELECT chat_type
      FROM Chats
      WHERE id = ?
    `)
    .bind(chatId)
    .first();

  if (!chat || chat.chat_type !== "group") {
    return notFound("Group not found");
  }

  if (!(await canMessageUser(env, auth.userId, target.id))) {
    return errorResponse(
      "This user cannot be added",
      403
    );
  }

  const existing = await isChatMember(
    env,
    chatId,
    target.id
  );

  if (existing) {
    return errorResponse(
      "User is already a group member",
      409
    );
  }

  const count = await env.DB
    .prepare(`
      SELECT COUNT(*) AS count
      FROM ChatMembers
      WHERE chat_id = ?
    `)
    .bind(chatId)
    .first();

  if (Number(count?.count || 0) >= MAX_GROUP_MEMBERS) {
    return errorResponse(
      "Group member limit reached",
      409
    );
  }

  await env.DB.batch([
    env.DB.prepare(`
      INSERT INTO ChatMembers (
        chat_id,
        user_id,
        role
      )
      VALUES (?, ?, 'member')
    `).bind(chatId, target.id),

    env.DB.prepare(`
      UPDATE Chats
      SET updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).bind(chatId)
  ]);

  await publishChatEvent(env, chatId, {
    type: "member.added",
    chat_id: chatId,
    user_id: target.id
  });

  return json({
    success: true,
    message: "Member added"
  }, 201);
}

async function handleRemoveChatMember(
  request,
  env,
  chatId,
  targetUserId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const requesterRole = await getChatRole(
    env,
    chatId,
    auth.userId
  );

  const targetRole = await getChatRole(
    env,
    chatId,
    targetUserId
  );

  if (!targetRole) {
    return notFound("Member not found");
  }

  if (targetRole === "owner") {
    return errorResponse(
      "The group owner cannot be removed",
      403
    );
  }

  const isSelf = targetUserId === auth.userId;
  const canModerate = ["owner", "admin"].includes(
    requesterRole
  );

  if (!isSelf && !canModerate) {
    return errorResponse(
      "You cannot remove this member",
      403
    );
  }

  if (
    requesterRole === "admin" &&
    targetRole === "admin"
  ) {
    return errorResponse(
      "Administrators cannot remove other administrators",
      403
    );
  }

  const result = await env.DB
    .prepare(`
      DELETE FROM ChatMembers
      WHERE chat_id = ? AND user_id = ?
    `)
    .bind(chatId, targetUserId)
    .run();

  if (!hasChanges(result)) {
    return notFound("Member not found");
  }

  await publishChatEvent(env, chatId, {
    type: "member.removed",
    chat_id: chatId,
    user_id: targetUserId
  });

  return json({
    success: true,
    message: isSelf
      ? "You left the group"
      : "Member removed"
  });
}

// ============================================================
// MESSAGES: LIST
// ============================================================

async function handleMessagesList(
  request,
  env,
  chatId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  if (!(await isChatMember(env, chatId, auth.userId))) {
    return notFound("Chat not found");
  }

  const url = new URL(request.url);
  const limit = parseLimit(
    url.searchParams.get("limit"),
    50,
    100
  );

  const before = url.searchParams.get("before");
  let cursor = null;

  if (before) {
    if (!isValidId(before)) {
      return errorResponse("Invalid message cursor", 400);
    }

    cursor = await env.DB
      .prepare(`
        SELECT created_at, id
        FROM Messages
        WHERE id = ? AND chat_id = ?
      `)
      .bind(before, chatId)
      .first();

    if (!cursor) {
      return errorResponse(
        "Cursor does not belong to this chat",
        400
      );
    }
  }

  let result;

  if (cursor) {
    result = await env.DB
      .prepare(`
        SELECT
          id,
          chat_id,
          sender_id,
          message_type,
          CASE
            WHEN deleted_at IS NOT NULL THEN NULL
            ELSE content
          END AS content,
          reply_to_id,
          created_at,
          edited_at,
          deleted_at
        FROM Messages
        WHERE chat_id = ?
          AND (
            created_at < ?
            OR (created_at = ? AND id < ?)
          )
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `)
      .bind(
        chatId,
        cursor.created_at,
        cursor.created_at,
        cursor.id,
        limit
      )
      .all();
  } else {
    result = await env.DB
      .prepare(`
        SELECT
          id,
          chat_id,
          sender_id,
          message_type,
          CASE
            WHEN deleted_at IS NOT NULL THEN NULL
            ELSE content
          END AS content,
          reply_to_id,
          created_at,
          edited_at,
          deleted_at
        FROM Messages
        WHERE chat_id = ?
        ORDER BY created_at DESC, id DESC
        LIMIT ?
      `)
      .bind(chatId, limit)
      .all();
  }

  return json({
    success: true,
    chat_id: chatId,
    count: result.results.length,
    messages: result.results,
    next_cursor: result.results.length
      ? result.results[result.results.length - 1].id
      : null
  });
}

// ============================================================
// MESSAGES: SEND
// ============================================================

async function handleSendMessage(
  request,
  env,
  chatId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  if (!(await isChatMember(env, chatId, auth.userId))) {
    return notFound("Chat not found");
  }

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const messageType = body.message_type || "text";

  if (messageType !== "text") {
    return json({
      success: false,
      error: "File storage is not configured",
      code: "STORAGE_NOT_CONFIGURED"
    }, 503);
  }

  if (
    !isValidString(body.content, 1, MAX_MESSAGE_LENGTH)
  ) {
    return errorResponse(
      `Message must contain 1-${MAX_MESSAGE_LENGTH} characters`,
      400
    );
  }

  const content = body.content.trim();

  if (/[\u0000]/.test(content)) {
    return errorResponse(
      "Message contains invalid characters",
      400
    );
  }

  let replyToId = null;

  if (
    body.reply_to_id !== undefined &&
    body.reply_to_id !== null
  ) {
    if (!isValidId(body.reply_to_id)) {
      return errorResponse(
        "Invalid reply_to_id",
        400
      );
    }

    const repliedMessage = await env.DB
      .prepare(`
        SELECT id
        FROM Messages
        WHERE id = ? AND chat_id = ?
      `)
      .bind(body.reply_to_id, chatId)
      .first();

    if (!repliedMessage) {
      return errorResponse(
        "Reply target does not belong to this chat",
        400
      );
    }

    replyToId = body.reply_to_id;
  }

  try {
    const messageId = crypto.randomUUID();

    await env.DB.batch([
      env.DB.prepare(`
        INSERT INTO Messages (
          id,
          chat_id,
          sender_id,
          content,
          message_type,
          reply_to_id
        )
        VALUES (?, ?, ?, ?, 'text', ?)
      `).bind(
        messageId,
        chatId,
        auth.userId,
        content,
        replyToId
      ),

      env.DB.prepare(`
        UPDATE Chats
        SET updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).bind(chatId)
    ]);

    const message = await env.DB
      .prepare(`
        SELECT
          id,
          chat_id,
          sender_id,
          message_type,
          content,
          reply_to_id,
          created_at,
          edited_at
        FROM Messages
        WHERE id = ?
      `)
      .bind(messageId)
      .first();

    await publishChatEvent(env, chatId, {
      type: "message.created",
      chat_id: chatId,
      message
    });

    return json({
      success: true,
      message
    }, 201);

  } catch (error) {
    logError("Send message failed", error);
    return errorResponse(
      "Could not send message",
      500
    );
  }
}

// ============================================================
// MESSAGES: EDIT
// ============================================================

async function handleEditMessage(
  request,
  env,
  messageId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  if (
    !isValidString(body.content, 1, MAX_MESSAGE_LENGTH)
  ) {
    return errorResponse("Invalid message content", 400);
  }

  const message = await env.DB
    .prepare(`
      SELECT id, chat_id, sender_id, deleted_at
      FROM Messages
      WHERE id = ?
    `)
    .bind(messageId)
    .first();

  if (
    !message ||
    !(await isChatMember(env, message.chat_id, auth.userId))
  ) {
    return notFound("Message not found");
  }

  if (message.sender_id !== auth.userId) {
    return errorResponse(
      "You can only edit your own messages",
      403
    );
  }

  if (message.deleted_at) {
    return errorResponse(
      "Deleted messages cannot be edited",
      409
    );
  }

  await env.DB
    .prepare(`
      UPDATE Messages
      SET content = ?,
          edited_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND sender_id = ?
        AND deleted_at IS NULL
    `)
    .bind(
      body.content.trim(),
      messageId,
      auth.userId
    )
    .run();

  const updated = await env.DB
    .prepare(`
      SELECT
        id,
        chat_id,
        sender_id,
        message_type,
        content,
        reply_to_id,
        created_at,
        edited_at
      FROM Messages
      WHERE id = ?
    `)
    .bind(messageId)
    .first();

  await publishChatEvent(env, message.chat_id, {
    type: "message.updated",
    chat_id: message.chat_id,
    message: updated
  });

  return json({
    success: true,
    message: updated
  });
}

// ============================================================
// MESSAGES: DELETE
// ============================================================

async function handleDeleteMessage(
  request,
  env,
  messageId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const message = await env.DB
    .prepare(`
      SELECT id, chat_id, sender_id, deleted_at
      FROM Messages
      WHERE id = ?
    `)
    .bind(messageId)
    .first();

  if (
    !message ||
    !(await isChatMember(env, message.chat_id, auth.userId))
  ) {
    return notFound("Message not found");
  }

  if (message.sender_id !== auth.userId) {
    return errorResponse(
      "You can only delete your own messages",
      403
    );
  }

  if (message.deleted_at) {
    return json({
      success: true,
      message: "Message was already deleted"
    });
  }

  await env.DB
    .prepare(`
      UPDATE Messages
      SET content = '',
          deleted_at = CURRENT_TIMESTAMP
      WHERE id = ?
        AND sender_id = ?
        AND deleted_at IS NULL
    `)
    .bind(messageId, auth.userId)
    .run();

  await publishChatEvent(env, message.chat_id, {
    type: "message.deleted",
    chat_id: message.chat_id,
    message_id: messageId
  });

  return json({
    success: true,
    message: "Message deleted"
  });
}

// ============================================================
// MESSAGE REACTIONS
// ============================================================

async function handleMessageReactions(
  request,
  env,
  messageId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const messageAccess = await getMessageChatForMember(
    env,
    messageId,
    auth.userId
  );

  if (!messageAccess) {
    return notFound("Message not found");
  }

  if (request.method === "GET") {
    const result = await env.DB
      .prepare(`
        SELECT
          reaction,
          COUNT(*) AS count,
          MAX(
            CASE WHEN user_id = ? THEN 1 ELSE 0 END
          ) AS reacted_by_me
        FROM MessageReactions
        WHERE message_id = ?
        GROUP BY reaction
        ORDER BY reaction
      `)
      .bind(auth.userId, messageId)
      .all();

    return json({
      success: true,
      message_id: messageId,
      reactions: result.results
    });
  }

  let body;

  try {
    body = await readBody(request);
  } catch {
    return errorResponse("Invalid request body", 400);
  }

  const reaction = body.reaction;

  if (
    typeof reaction !== "string" ||
    reaction.trim().length === 0 ||
    [...reaction].length > 16 ||
    /[\u0000-\u001f]/.test(reaction)
  ) {
    return errorResponse(
      "Invalid reaction",
      400
    );
  }

  const normalized = reaction.trim();

  if (request.method === "POST") {
    const result = await env.DB
      .prepare(`
        INSERT OR IGNORE INTO MessageReactions (
          id,
          message_id,
          user_id,
          reaction
        )
        VALUES (?, ?, ?, ?)
      `)
      .bind(
        crypto.randomUUID(),
        messageId,
        auth.userId,
        normalized
      )
      .run();

    await publishChatEvent(env, messageAccess.chat_id, {
      type: "reaction.updated",
      chat_id: messageAccess.chat_id,
      message_id: messageId
    });

    return json({
      success: true,
      added: hasChanges(result)
    }, hasChanges(result) ? 201 : 200);
  }

  if (request.method === "DELETE") {
    const result = await env.DB
      .prepare(`
        DELETE FROM MessageReactions
        WHERE message_id = ?
          AND user_id = ?
          AND reaction = ?
      `)
      .bind(
        messageId,
        auth.userId,
        normalized
      )
      .run();

    if (!hasChanges(result)) {
      return notFound("Reaction not found");
    }

    await publishChatEvent(env, messageAccess.chat_id, {
      type: "reaction.updated",
      chat_id: messageAccess.chat_id,
      message_id: messageId
    });

    return json({
      success: true,
      message: "Reaction removed"
    });
  }

  return errorResponse("Method not allowed", 405);
}

// ============================================================
// CHAT READ STATES
// ============================================================

async function handleChatReadStates(
  request,
  env,
  chatId,
  action
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  if (!(await isChatMember(env, chatId, auth.userId))) {
    return notFound("Chat not found");
  }

  if (action === "list") {
    const result = await env.DB
      .prepare(`
        SELECT
          ChatReadStates.user_id,
          Users.username,
          UserProfiles.display_name,
          ChatReadStates.last_read_message_id,
          ChatReadStates.updated_at
        FROM ChatReadStates
        INNER JOIN Users
          ON Users.id = ChatReadStates.user_id
        LEFT JOIN UserProfiles
          ON UserProfiles.user_id = Users.id
        WHERE ChatReadStates.chat_id = ?
        ORDER BY ChatReadStates.updated_at DESC
      `)
      .bind(chatId)
      .all();

    return json({
      success: true,
      chat_id: chatId,
      count: result.results.length,
      read_states: result.results
    });
  }

  if (action === "update") {
    let body;

    try {
      body = await readBody(request);
    } catch {
      return errorResponse("Invalid request body", 400);
    }

    const messageId = body.last_read_message_id;

    if (!isValidId(messageId)) {
      return errorResponse(
        "last_read_message_id is required",
        400
      );
    }

    const candidate = await env.DB
      .prepare(`
        SELECT id, created_at
        FROM Messages
        WHERE id = ? AND chat_id = ?
      `)
      .bind(messageId, chatId)
      .first();

    if (!candidate) {
      return errorResponse(
        "Message does not belong to this chat",
        400
      );
    }

    const current = await env.DB
      .prepare(`
        SELECT
          ChatReadStates.last_read_message_id,
          Messages.created_at AS last_read_created_at
        FROM ChatReadStates
        LEFT JOIN Messages
          ON Messages.id = ChatReadStates.last_read_message_id
        WHERE ChatReadStates.chat_id = ?
          AND ChatReadStates.user_id = ?
      `)
      .bind(chatId, auth.userId)
      .first();

    if (
      current?.last_read_created_at &&
      Date.parse(current.last_read_created_at) >
        Date.parse(candidate.created_at)
    ) {
      return errorResponse(
        "Read position cannot move backwards",
        409
      );
    }

    await env.DB
      .prepare(`
        INSERT INTO ChatReadStates (
          chat_id,
          user_id,
          last_read_message_id,
          updated_at
        )
        VALUES (?, ?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(chat_id, user_id)
        DO UPDATE SET
          last_read_message_id = excluded.last_read_message_id,
          updated_at = CURRENT_TIMESTAMP
      `)
      .bind(chatId, auth.userId, messageId)
      .run();

    await publishChatEvent(env, chatId, {
      type: "chat.read",
      chat_id: chatId,
      user_id: auth.userId,
      last_read_message_id: messageId
    });

    return json({
      success: true,
      chat_id: chatId,
      last_read_message_id: messageId
    });
  }

  return errorResponse("Method not allowed", 405);
}

// ============================================================
// DEVICES AND SESSIONS
// ============================================================

async function handleDevicesList(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const result = await env.DB
    .prepare(`
      SELECT
        Devices.id,
        Devices.device_name,
        Devices.platform,
        Devices.created_at,
        Devices.last_seen_at,
        Devices.session_id,
        CASE
          WHEN Sessions.id IS NULL THEN 0
          ELSE 1
        END AS session_active,
        CASE
          WHEN Devices.session_id = ? THEN 1
          ELSE 0
        END AS current_device
      FROM Devices
      LEFT JOIN Sessions
        ON Sessions.id = Devices.session_id
      WHERE Devices.user_id = ?
      ORDER BY Devices.last_seen_at DESC
      LIMIT 100
    `)
    .bind(auth.sessionId, auth.userId)
    .all();

  return json({
    success: true,
    count: result.results.length,
    devices: result.results
  });
}

async function handleRevokeDevice(
  request,
  env,
  deviceId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const device = await env.DB
    .prepare(`
      SELECT id, session_id
      FROM Devices
      WHERE id = ? AND user_id = ?
    `)
    .bind(deviceId, auth.userId)
    .first();

  if (!device) return notFound("Device not found");

  if (device.session_id === auth.sessionId) {
    return errorResponse(
      "Use logout to terminate the current session",
      409
    );
  }

  await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM Sessions
      WHERE id = ? AND user_id = ?
    `).bind(device.session_id, auth.userId),

    env.DB.prepare(`
      DELETE FROM Devices
      WHERE id = ? AND user_id = ?
    `).bind(deviceId, auth.userId)
  ]);

  return json({
    success: true,
    message: "Device session revoked"
  });
}

async function handleLogoutAll(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  await env.DB.batch([
    env.DB.prepare(`
      DELETE FROM Sessions
      WHERE user_id = ?
    `).bind(auth.userId),

    env.DB.prepare(`
      DELETE FROM Devices
      WHERE user_id = ?
    `).bind(auth.userId)
  ]);

  return json({
    success: true,
    message: "All sessions terminated"
  });
}

// ============================================================
// PRESENCE
// ============================================================

async function handleGetPresence(
  request,
  env,
  targetUserId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const target = await env.DB
    .prepare(`
      SELECT id
      FROM Users
      WHERE id = ?
    `)
    .bind(targetUserId)
    .first();

  if (!target) return notFound("User not found");

  const privacy = await env.DB
    .prepare(`
      SELECT online_visibility, last_seen_visibility
      FROM UserPrivacy
      WHERE user_id = ?
    `)
    .bind(targetUserId)
    .first();

  const onlineVisibility =
    privacy?.online_visibility || "everyone";

  const lastSeenVisibility =
    privacy?.last_seen_visibility || "everyone";

  const isSelf = auth.userId === targetUserId;

  const contact = isSelf || await areContacts(
    env,
    targetUserId,
    auth.userId
  );

  const blocked = !isSelf && await areUsersBlocked(
    env,
    targetUserId,
    auth.userId
  );

  if (
    blocked ||
    (!isSelf &&
      onlineVisibility === "nobody" &&
      lastSeenVisibility === "nobody") ||
    (!isSelf &&
      !contact &&
      onlineVisibility === "contacts" &&
      lastSeenVisibility === "contacts")
  ) {
    return json({
      success: true,
      visible: false
    });
  }

  if (!env.USER_CONNECTIONS ||
      !env.REALTIME_INTERNAL_SECRET) {
    return json({
      success: true,
      visible: true,
      online: null,
      last_seen_at: null,
      realtime_available: false
    });
  }

  const id = env.USER_CONNECTIONS.idFromName(targetUserId);
  const stub = env.USER_CONNECTIONS.get(id);

  const result = await stub.fetch(
    "https://chatcore.internal/presence",
    {
      headers: {
        "X-ChatCore-Internal-Secret":
          env.REALTIME_INTERNAL_SECRET
      }
    }
  );

  const presence = await result.json();

  return json({
    success: true,
    visible: true,
    online:
      isSelf || (
        onlineVisibility === "everyone" ||
        (onlineVisibility === "contacts" && contact)
      )
        ? presence.online
        : null,
    last_seen_at:
      isSelf || (
        lastSeenVisibility === "everyone" ||
        (lastSeenVisibility === "contacts" && contact)
      )
        ? presence.last_seen_at
        : null,
    realtime_available: true
  });
}

// ============================================================
// STORAGE STATUS
// ============================================================

async function handleStorageStatus(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  const configured = Boolean(
    env.LOCAL_STORAGE_URL &&
    env.LOCAL_STORAGE_API_KEY
  );

  return json({
    success: true,
    provider: configured ? "local" : "not_configured",
    configured,
    uploads_enabled: false,
    message: configured
      ? "Storage credentials exist; upload adapter is not enabled yet."
      : "Configure the local Storage Server before enabling uploads."
  });
}

// ============================================================
// REALTIME SECRET VALIDATION
// ============================================================

function hasRealtimeSecret(env) {
  return (
    typeof env.REALTIME_INTERNAL_SECRET === "string" &&
    encoder.encode(env.REALTIME_INTERNAL_SECRET).length >= 32
  );
}

// ============================================================
// CHAT WEBSOCKET
// ============================================================

async function handleChatWebSocket(
  request,
  env,
  chatId
) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  if (!(await isChatMember(env, chatId, auth.userId))) {
    return notFound("Chat not found");
  }

  if (!env.CHAT_ROOMS) {
    return errorResponse(
      "Chat realtime is not configured",
      503
    );
  }

  if (!hasRealtimeSecret(env)) {
    return errorResponse(
      "Realtime authentication is not configured",
      503
    );
  }

  if (
    request.headers.get("Upgrade")?.toLowerCase() !==
    "websocket"
  ) {
    return errorResponse(
      "WebSocket upgrade required",
      426
    );
  }

  const id = env.CHAT_ROOMS.idFromName(chatId);
  const stub = env.CHAT_ROOMS.get(id);

  // PATCH: forward the upgraded WebSocket request to /connect.
  const forwarded = new Request(
    new URL("/connect", request.url),
    request
  );

  forwarded.headers.set(
    "X-ChatCore-Internal-Secret",
    env.REALTIME_INTERNAL_SECRET
  );

  forwarded.headers.set(
    "X-ChatCore-User-ID",
    auth.userId
  );

  forwarded.headers.set(
    "X-ChatCore-Chat-ID",
    chatId
  );

  return stub.fetch(forwarded);
}

// ============================================================
// PRESENCE WEBSOCKET
// ============================================================

async function handlePresenceWebSocket(request, env) {
  const auth = await getAuth(request, env);

  if (!auth) return unauthorized();

  if (!env.USER_CONNECTIONS) {
    return errorResponse(
      "Presence realtime is not configured",
      503
    );
  }

  if (!hasRealtimeSecret(env)) {
    return errorResponse(
      "Realtime authentication is not configured",
      503
    );
  }

  if (
    request.headers.get("Upgrade")?.toLowerCase() !==
    "websocket"
  ) {
    return errorResponse(
      "WebSocket upgrade required",
      426
    );
  }

  const id = env.USER_CONNECTIONS.idFromName(auth.userId);
  const stub = env.USER_CONNECTIONS.get(id);

  // PATCH: forward the upgraded WebSocket request to /connect.
  const forwarded = new Request(
    new URL("/connect", request.url),
    request
  );

  forwarded.headers.set(
    "X-ChatCore-Internal-Secret",
    env.REALTIME_INTERNAL_SECRET
  );

  forwarded.headers.set(
    "X-ChatCore-User-ID",
    auth.userId
  );

  return stub.fetch(forwarded);
}


// ============================================================
// CHANNELS: persistent public/private channels, subscriptions,
// posts, reactions and threaded comments.
// ============================================================
async function ensureChannelSchema(env) {
  const statements = [
    `CREATE TABLE IF NOT EXISTS Channels (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, slug TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '', owner_id TEXT NOT NULL,
      is_public INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS ChannelMembers (
      channel_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'subscriber',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(channel_id, user_id)
    )`,
    `CREATE TABLE IF NOT EXISTS ChannelPosts (
      id TEXT PRIMARY KEY, channel_id TEXT NOT NULL, author_id TEXT NOT NULL,
      text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT
    )`,
    `CREATE TABLE IF NOT EXISTS ChannelPostReactions (
      post_id TEXT NOT NULL, user_id TEXT NOT NULL, reaction TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(post_id, user_id, reaction)
    )`,
    `CREATE TABLE IF NOT EXISTS ChannelComments (
      id TEXT PRIMARY KEY, post_id TEXT NOT NULL, author_id TEXT NOT NULL,
      text TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_channel_posts ON ChannelPosts(channel_id, created_at DESC)`,
    `CREATE INDEX IF NOT EXISTS idx_channel_comments ON ChannelComments(post_id, created_at)`
  ];
  for (const sql of statements) await env.DB.prepare(sql).run();
}

async function handleChannels(request, env, channelId, postId) {
  const auth = await getAuth(request, env);
  if (!auth) return unauthorized();
  await ensureChannelSchema(env);

  const bodyOrError = async () => {
    try { return await readBody(request, 40000); }
    catch { return null; }
  };

  if (!channelId) {
    if (request.method === "GET") {
      const result = await env.DB.prepare(`
        SELECT C.id, C.name, C.slug, C.description, C.owner_id, C.is_public,
          C.created_at, U.username AS owner_username,
          (SELECT COUNT(*) FROM ChannelMembers CM WHERE CM.channel_id=C.id) AS subscribers,
          EXISTS(SELECT 1 FROM ChannelMembers Mine WHERE Mine.channel_id=C.id AND Mine.user_id=?) AS subscribed
        FROM Channels C JOIN Users U ON U.id=C.owner_id
        WHERE C.is_public=1 OR EXISTS(
          SELECT 1 FROM ChannelMembers Mine WHERE Mine.channel_id=C.id AND Mine.user_id=?
        ) ORDER BY C.created_at DESC
      `).bind(auth.userId, auth.userId).all();
      return json({ success:true, channels:result.results });
    }
    if (request.method === "POST") {
      const body = await bodyOrError();
      if (!body) return errorResponse("Invalid request body");
      const name = typeof body.name === "string" ? body.name.trim() : "";
      const description = typeof body.description === "string" ? body.description.trim() : "";
      if (!isValidString(name, 2, 80) || description.length > 500) return errorResponse("Channel name must be 2–80 characters; description up to 500");
      const slug = (typeof body.slug === "string" ? body.slug : name)
        .toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g,"")
        .replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,60);
      const id = crypto.randomUUID();
      try {
        await env.DB.prepare(`INSERT INTO Channels(id,name,slug,description,owner_id,is_public) VALUES(?,?,?,?,?,?)`)
          .bind(id,name,slug || id.slice(0,8),description,auth.userId,body.is_public === false ? 0 : 1).run();
        await env.DB.prepare(`INSERT INTO ChannelMembers(channel_id,user_id,role) VALUES(?,?,'owner')`)
          .bind(id,auth.userId).run();
      } catch (error) {
        if (String(error?.message || "").includes("UNIQUE")) return errorResponse("A channel with this name already exists",409);
        throw error;
      }
      return json({ success:true, channel:{id,name,slug,description,owner_id:auth.userId,is_public:body.is_public === false ? 0 : 1,subscribed:1,subscribers:1} },201);
    }
    return errorResponse("Method not allowed",405);
  }

  const channel = await env.DB.prepare(`SELECT * FROM Channels WHERE id=?`).bind(channelId).first();
  if (!channel) return notFound("Channel not found");

  if (!postId && request.method === "POST" && new URL(request.url).pathname.endsWith("/subscribe")) {
    if (!channel.is_public && channel.owner_id !== auth.userId) return errorResponse("This channel is private",403);
    await env.DB.prepare(`INSERT OR IGNORE INTO ChannelMembers(channel_id,user_id,role) VALUES(?,?,'subscriber')`).bind(channelId,auth.userId).run();
    return json({success:true,subscribed:true});
  }
  if (!postId && request.method === "DELETE" && new URL(request.url).pathname.endsWith("/subscribe")) {
    if (channel.owner_id === auth.userId) return errorResponse("The channel owner cannot unsubscribe",409);
    await env.DB.prepare(`DELETE FROM ChannelMembers WHERE channel_id=? AND user_id=?`).bind(channelId,auth.userId).run();
    return json({success:true,subscribed:false});
  }

  const membership = await env.DB.prepare(`SELECT role FROM ChannelMembers WHERE channel_id=? AND user_id=?`).bind(channelId,auth.userId).first();
  if (!channel.is_public && !membership) return notFound("Channel not found");

  if (!postId) {
    if (request.method === "GET") {
      const posts = await env.DB.prepare(`
        SELECT P.id,P.channel_id,P.author_id,P.text,P.created_at,U.username AS author_username,
          (SELECT COUNT(*) FROM ChannelPostReactions R WHERE R.post_id=P.id) AS reaction_count,
          (SELECT COUNT(*) FROM ChannelComments C WHERE C.post_id=P.id) AS comment_count,
          EXISTS(SELECT 1 FROM ChannelPostReactions Mine WHERE Mine.post_id=P.id AND Mine.user_id=?) AS reacted_by_me
        FROM ChannelPosts P JOIN Users U ON U.id=P.author_id
        WHERE P.channel_id=? ORDER BY P.created_at DESC LIMIT 100
      `).bind(auth.userId,channelId).all();
      return json({success:true,channel,posts:posts.results});
    }
    if (request.method === "POST") {
      if (!membership) return errorResponse("Subscribe to this channel before publishing",403);
      const body = await bodyOrError();
      const text = typeof body?.text === "string" ? body.text.trim() : "";
      if (!isValidString(text,1,8000)) return errorResponse("Post text must be 1–8000 characters");
      const id = crypto.randomUUID();
      await env.DB.prepare(`INSERT INTO ChannelPosts(id,channel_id,author_id,text) VALUES(?,?,?,?)`).bind(id,channelId,auth.userId,text).run();
      return json({success:true,post:{id,channel_id:channelId,author_id:auth.userId,text}},201);
    }
  }

  if (postId) {
    const post = await env.DB.prepare(`SELECT id,channel_id,author_id FROM ChannelPosts WHERE id=? AND channel_id=?`).bind(postId,channelId).first();
    if (!post) return notFound("Post not found");
    const pathname = new URL(request.url).pathname;
    if (pathname.endsWith("/reactions")) {
      if (request.method === "GET") {
        const rows = await env.DB.prepare(`SELECT reaction,COUNT(*) AS count,MAX(CASE WHEN user_id=? THEN 1 ELSE 0 END) AS reacted_by_me FROM ChannelPostReactions WHERE post_id=? GROUP BY reaction`).bind(auth.userId,postId).all();
        return json({success:true,reactions:rows.results});
      }
      const body = await bodyOrError();
      const reaction = typeof body?.reaction === "string" ? body.reaction.trim() : "";
      if (!isValidString(reaction,1,16)) return errorResponse("Invalid reaction");
      if (request.method === "POST") {
        await env.DB.prepare(`INSERT OR IGNORE INTO ChannelPostReactions(post_id,user_id,reaction) VALUES(?,?,?)`).bind(postId,auth.userId,reaction).run();
      } else if (request.method === "DELETE") {
        await env.DB.prepare(`DELETE FROM ChannelPostReactions WHERE post_id=? AND user_id=? AND reaction=?`).bind(postId,auth.userId,reaction).run();
      } else return errorResponse("Method not allowed",405);
      return json({success:true});
    }
    if (pathname.endsWith("/comments")) {
      if (request.method === "GET") {
        const rows = await env.DB.prepare(`SELECT C.id,C.post_id,C.author_id,C.text,C.created_at,U.username AS author_username FROM ChannelComments C JOIN Users U ON U.id=C.author_id WHERE C.post_id=? ORDER BY C.created_at ASC LIMIT 500`).bind(postId).all();
        return json({success:true,comments:rows.results});
      }
      if (request.method === "POST") {
        const body = await bodyOrError();
        const text = typeof body?.text === "string" ? body.text.trim() : "";
        if (!isValidString(text,1,2000)) return errorResponse("Comment must be 1–2000 characters");
        const id = crypto.randomUUID();
        await env.DB.prepare(`INSERT INTO ChannelComments(id,post_id,author_id,text) VALUES(?,?,?,?)`).bind(id,postId,auth.userId,text).run();
        return json({success:true,comment:{id,post_id:postId,author_id:auth.userId,text}},201);
      }
    }
  }
  return errorResponse("Method not allowed",405);
}

// ============================================================
// MAIN WORKER
// ============================================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    if (method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: CORS_HEADERS
      });
    }

    try {
      if (path === "/" && method === "GET") {
        return json({
          name: "ChatCore API",
          version: VERSION,
          status: "online"
        });
      }

      if (path === "/api/v1/health" && method === "GET") {
        return json({
          success: true,
          service: "ChatCore API",
          status: "healthy",
          version: VERSION
        });
      }

      if (path === "/api/v1/database/health" && method === "GET") {
        return json({
          success: true,
          database: env.DB ? "connected" : "not_configured"
        });
      }

      if (!env.DB) {
        return errorResponse(
          "Database is not configured",
          503
        );
      }

      if (
        typeof env.JWT_SECRET !== "string" ||
        encoder.encode(env.JWT_SECRET).length < 32
      ) {
        return errorResponse(
          "API authentication is not configured",
          503
        );
      }

      if (path === "/api/v1/channels") {
        return await handleChannels(request, env, null, null);
      }
      const channelSubscribeMatch = path.match(/^\/api\/v1\/channels\/([^/]+)\/subscribe$/);
      const channelPostsMatch = path.match(/^\/api\/v1\/channels\/([^/]+)\/posts$/);
      const channelPostActionMatch = path.match(/^\/api\/v1\/channels\/([^/]+)\/posts\/([^/]+)\/(reactions|comments)$/);
      if (channelSubscribeMatch || channelPostsMatch || channelPostActionMatch) {
        const match = channelPostActionMatch || channelSubscribeMatch || channelPostsMatch;
        const ids = match.slice(1).map(decodePathId);
        if (ids.some(id => !id)) return errorResponse("Invalid channel or post id",400);
        return await handleChannels(request, env, ids[0], channelPostActionMatch ? ids[1] : null);
      }

      const contactDeleteMatch = path.match(
        /^\/api\/v1\/contacts\/([^/]+)$/
      );

      const blockDeleteMatch = path.match(
        /^\/api\/v1\/blocks\/([^/]+)$/
      );

      const friendActionMatch = path.match(
        /^\/api\/v1\/friend-requests\/([^/]+)\/(accept|reject)$/
      );

      const friendCancelMatch = path.match(
        /^\/api\/v1\/friend-requests\/([^/]+)$/
      );

      const reactionMatch = path.match(
        /^\/api\/v1\/messages\/([^/]+)\/reactions$/
      );

      const messageMatch = path.match(
        /^\/api\/v1\/messages\/([^/]+)$/
      );

      const chatMembersMatch = path.match(
        /^\/api\/v1\/chats\/([^/]+)\/members$/
      );

      const chatMemberMatch = path.match(
        /^\/api\/v1\/chats\/([^/]+)\/members\/([^/]+)$/
      );

      const chatMessagesMatch = path.match(
        /^\/api\/v1\/chats\/([^/]+)\/messages$/
      );

      const chatReadStatesMatch = path.match(
        /^\/api\/v1\/chats\/([^/]+)\/read-states$/
      );

      const chatReadStateMatch = path.match(
        /^\/api\/v1\/chats\/([^/]+)\/read-state$/
      );

      const chatMatch = path.match(
        /^\/api\/v1\/chats\/([^/]+)$/
      );

      const chatRealtimeMatch = path.match(
        /^\/api\/v1\/realtime\/chats\/([^/]+)$/
      );

      const presenceMatch = path.match(
        /^\/api\/v1\/users\/([^/]+)\/presence$/
      );

      const deviceMatch = path.match(
        /^\/api\/v1\/devices\/([^/]+)$/
      );

      const decodeMatch = match => match
        ? match.slice(1).map(decodePathId)
        : null;

      const contactDeleteId = decodeMatch(contactDeleteMatch)?.[0];
      const blockDeleteId = decodeMatch(blockDeleteMatch)?.[0];
      const friendActionParts = decodeMatch(friendActionMatch);
      const friendCancelId = decodeMatch(friendCancelMatch)?.[0];
      const reactionId = decodeMatch(reactionMatch)?.[0];
      const messageId = decodeMatch(messageMatch)?.[0];
      const chatMembersId = decodeMatch(chatMembersMatch)?.[0];
      const chatMemberParts = decodeMatch(chatMemberMatch);
      const chatMessagesId = decodeMatch(chatMessagesMatch)?.[0];
      const chatReadStatesId = decodeMatch(chatReadStatesMatch)?.[0];
      const chatReadStateId = decodeMatch(chatReadStateMatch)?.[0];
      const chatId = decodeMatch(chatMatch)?.[0];
      const chatRealtimeId = decodeMatch(chatRealtimeMatch)?.[0];
      const presenceUserId = decodeMatch(presenceMatch)?.[0];
      const deviceId = decodeMatch(deviceMatch)?.[0];

      // ------------------------------------------------------
      // AUTH ROUTES
      // ------------------------------------------------------

      if (path === "/api/v1/auth/register" && method === "POST") {
        return await handleRegister(request, env);
      }

      if (path === "/api/v1/auth/verify-email" && method === "POST") {
        return await handleVerifyEmail(request, env);
      }

      if (path === "/api/v1/auth/resend-verification" && method === "POST") {
        return await handleResendVerification(request, env);
      }

      if (path === "/api/v1/auth/login" && method === "POST") {
        return await handleLogin(request, env);
      }

      if (path === "/api/v1/auth/refresh" && method === "POST") {
        return await handleRefresh(request, env);
      }

      if (path === "/api/v1/auth/password/forgot" && method === "POST") {
        return await handleForgotPassword(request, env);
      }

      if (path === "/api/v1/auth/password/reset" && method === "POST") {
        return await handleResetPassword(request, env);
      }

      if (path === "/api/v1/auth/logout" && method === "POST") {
        return await handleLogout(request, env);
      }

      // ------------------------------------------------------
      // USER ROUTES
      // ------------------------------------------------------

      if (path === "/api/v1/users/me" && method === "GET") {
        return await handleMe(request, env);
      }

      if (path === "/api/v1/users/me" && method === "PATCH") {
        return await handleUpdateProfile(request, env);
      }

      if (path === "/api/v1/users/me/privacy" && method === "GET") {
        return await handleGetPrivacy(request, env);
      }

      if (path === "/api/v1/users/me/privacy" && method === "PATCH") {
        return await handleUpdatePrivacy(request, env);
      }

      if (path === "/api/v1/users/search" && method === "GET") {
        return await handleUserSearch(request, env);
      }

      if (presenceMatch && method === "GET") {
        if (!presenceUserId) {
          return errorResponse("Invalid user ID", 400);
        }

        return await handleGetPresence(
          request,
          env,
          presenceUserId
        );
      }

      // ------------------------------------------------------
      // CONTACTS AND FRIEND REQUESTS
      // ------------------------------------------------------

      if (path === "/api/v1/contacts" && method === "GET") {
        return await handleContactsList(request, env);
      }

      if (path === "/api/v1/contacts" && method === "POST") {
        return await handleDeprecatedAddContact(request, env);
      }

      if (contactDeleteMatch && method === "DELETE") {
        if (!contactDeleteId) {
          return errorResponse("Invalid contact ID", 400);
        }

        return await handleRemoveContact(
          request,
          env,
          contactDeleteId
        );
      }

      if (path === "/api/v1/friend-requests" && method === "GET") {
        return await handleFriendRequestsList(request, env);
      }

      if (path === "/api/v1/friend-requests" && method === "POST") {
        return await handleCreateFriendRequest(request, env);
      }

      if (friendActionMatch && method === "POST") {
        if (!friendActionParts?.[0]) {
          return errorResponse("Invalid request ID", 400);
        }

        return await handleFriendRequestAction(
          request,
          env,
          friendActionParts[0],
          friendActionMatch[2]
        );
      }

      if (friendCancelMatch && method === "DELETE") {
        if (!friendCancelId) {
          return errorResponse("Invalid request ID", 400);
        }

        return await handleFriendRequestAction(
          request,
          env,
          friendCancelId,
          "cancel"
        );
      }

      // ------------------------------------------------------
      // BLOCKS
      // ------------------------------------------------------

      if (path === "/api/v1/blocks" && method === "GET") {
        return await handleBlocksList(request, env);
      }

      if (path === "/api/v1/blocks" && method === "POST") {
        return await handleAddBlock(request, env);
      }

      if (blockDeleteMatch && method === "DELETE") {
        if (!blockDeleteId) {
          return errorResponse("Invalid user ID", 400);
        }

        return await handleRemoveBlock(
          request,
          env,
          blockDeleteId
        );
      }

      // ------------------------------------------------------
      // CHATS
      // ------------------------------------------------------

      if (path === "/api/v1/chats" && method === "GET") {
        return await handleChatsList(request, env);
      }

      if (path === "/api/v1/chats" && method === "POST") {
        return await handleCreateGroupChat(request, env);
      }

      if (path === "/api/v1/chats/private" && method === "POST") {
        return await handleCreatePrivateChat(request, env);
      }

      if (chatMatch && method === "GET") {
        if (!chatId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleChatDetails(
          request,
          env,
          chatId
        );
      }

      if (chatMembersMatch && method === "POST") {
        if (!chatMembersId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleAddChatMember(
          request,
          env,
          chatMembersId
        );
      }

      if (chatMemberMatch && method === "DELETE") {
        if (
          !chatMemberParts?.[0] ||
          !chatMemberParts?.[1]
        ) {
          return errorResponse("Invalid member ID", 400);
        }

        return await handleRemoveChatMember(
          request,
          env,
          chatMemberParts[0],
          chatMemberParts[1]
        );
      }

      // ------------------------------------------------------
      // MESSAGES
      // ------------------------------------------------------

      if (chatMessagesMatch && method === "GET") {
        if (!chatMessagesId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleMessagesList(
          request,
          env,
          chatMessagesId
        );
      }

      if (chatMessagesMatch && method === "POST") {
        if (!chatMessagesId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleSendMessage(
          request,
          env,
          chatMessagesId
        );
      }

      if (messageMatch && method === "PATCH") {
        if (!messageId) {
          return errorResponse("Invalid message ID", 400);
        }

        return await handleEditMessage(
          request,
          env,
          messageId
        );
      }

      if (messageMatch && method === "DELETE") {
        if (!messageId) {
          return errorResponse("Invalid message ID", 400);
        }

        return await handleDeleteMessage(
          request,
          env,
          messageId
        );
      }

      if (
        reactionMatch &&
        ["GET", "POST", "DELETE"].includes(method)
      ) {
        if (!reactionId) {
          return errorResponse("Invalid message ID", 400);
        }

        return await handleMessageReactions(
          request,
          env,
          reactionId
        );
      }

      if (chatReadStatesMatch && method === "GET") {
        if (!chatReadStatesId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleChatReadStates(
          request,
          env,
          chatReadStatesId,
          "list"
        );
      }

      if (chatReadStateMatch && method === "PUT") {
        if (!chatReadStateId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleChatReadStates(
          request,
          env,
          chatReadStateId,
          "update"
        );
      }

      // ------------------------------------------------------
      // DEVICES
      // ------------------------------------------------------

      if (path === "/api/v1/devices" && method === "GET") {
        return await handleDevicesList(request, env);
      }

      if (path === "/api/v1/devices" && method === "DELETE") {
        return await handleLogoutAll(request, env);
      }

      if (deviceMatch && method === "DELETE") {
        if (!deviceId) {
          return errorResponse("Invalid device ID", 400);
        }

        return await handleRevokeDevice(
          request,
          env,
          deviceId
        );
      }

      // ------------------------------------------------------
      // REALTIME
      // ------------------------------------------------------

      if (chatRealtimeMatch && method === "GET") {
        if (!chatRealtimeId) {
          return errorResponse("Invalid chat ID", 400);
        }

        return await handleChatWebSocket(
          request,
          env,
          chatRealtimeId
        );
      }

      if (
        path === "/api/v1/realtime/presence" &&
        method === "GET"
      ) {
        return await handlePresenceWebSocket(
          request,
          env
        );
      }

      // ------------------------------------------------------
      // STORAGE STATUS
      // ------------------------------------------------------

      if (
        path === "/api/v1/storage/status" &&
        method === "GET"
      ) {
        return await handleStorageStatus(request, env);
      }

      return errorResponse("Endpoint not found", 404);

    } catch (error) {
      logError("API error", error);

      return errorResponse(
        "Internal server error",
        500
      );
    }
  }
};

// ============================================================
// DURABLE OBJECT: CHAT ROOM
// ============================================================

export class ChatRoom {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  isInternal(request) {
    return (
      hasRealtimeSecret(this.env) &&
      request.headers.get("X-ChatCore-Internal-Secret") ===
        this.env.REALTIME_INTERNAL_SECRET
    );
  }

  broadcast(event, excludedUserId = null) {
    const payload = JSON.stringify(event);

    for (const socket of this.ctx.getWebSockets()) {
      if (socket.readyState !== 1) continue;

      const attachment = socket.deserializeAttachment();

      if (
        excludedUserId &&
        attachment?.userId === excludedUserId
      ) {
        continue;
      }

      try {
        socket.send(payload);
      } catch (error) {
        console.error("WebSocket send failed:", error);
      }
    }
  }

  async fetch(request) {
    if (!this.isInternal(request)) {
      return new Response("Forbidden", { status: 403 });
    }

    const url = new URL(request.url);

    if (
      url.pathname === "/broadcast" &&
      request.method === "POST"
    ) {
      const event = await request.json();

      if (
        !event ||
        typeof event.type !== "string"
      ) {
        return new Response("Invalid event", {
          status: 400
        });
      }

      this.broadcast(event);

      return Response.json({
        success: true
      });
    }

    if (
      url.pathname === "/connect" &&
      request.headers.get("Upgrade")?.toLowerCase() ===
        "websocket"
    ) {
      const userId = request.headers.get(
        "X-ChatCore-User-ID"
      );

      const chatId = request.headers.get(
        "X-ChatCore-Chat-ID"
      );

      if (!isValidId(userId) || !isValidId(chatId)) {
        return new Response("Invalid connection", {
          status: 400
        });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server, [
        `user:${userId}`
      ]);

      server.serializeAttachment({
        userId,
        chatId
      });

      server.send(JSON.stringify({
        type: "connected",
        chat_id: chatId
      }));

      this.broadcast({
        type: "presence.joined",
        chat_id: chatId,
        user_id: userId
      }, userId);

      return new Response(null, {
        status: 101,
        webSocket: client
      });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage(socket, message) {
    if (
      typeof message !== "string" ||
      message.length > 4096
    ) {
      socket.close(1009, "Message too large");
      return;
    }

    let data;

    try {
      data = JSON.parse(message);
    } catch {
      socket.send(JSON.stringify({
        type: "error",
        error: "Invalid JSON"
      }));
      return;
    }

    const attachment = socket.deserializeAttachment();
    const userId = attachment?.userId;
    const chatId = attachment?.chatId;

    if (!userId || !chatId) {
      socket.close(1008, "Invalid connection state");
      return;
    }

    if (data.type === "ping") {
      socket.send(JSON.stringify({
        type: "pong",
        timestamp: Date.now()
      }));
      return;
    }

    if (data.type === "typing") {
      this.broadcast({
        type: "typing",
        chat_id: chatId,
        user_id: userId,
        active: Boolean(data.active)
      }, userId);

      return;
    }

    socket.send(JSON.stringify({
      type: "error",
      error: "Unsupported realtime event"
    }));
  }

  async webSocketClose(
    socket,
    code,
    reason,
    wasClean
  ) {
    const attachment = socket.deserializeAttachment();

    this.broadcast({
      type: "presence.left",
      chat_id: attachment?.chatId || null,
      user_id: attachment?.userId || null
    });

    try {
      socket.close(code, reason);
    } catch {
      // The socket may already be closed.
    }
  }

  async webSocketError(socket) {
    try {
      socket.close(1011, "WebSocket error");
    } catch {
      // Ignore close errors.
    }
  }
}

// ============================================================
// DURABLE OBJECT: USER CONNECTION / PRESENCE
// ============================================================

export class UserConnection {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.env = env;
  }

  isInternal(request) {
    return (
      hasRealtimeSecret(this.env) &&
      request.headers.get("X-ChatCore-Internal-Secret") ===
        this.env.REALTIME_INTERNAL_SECRET
    );
  }

  async fetch(request) {
    if (!this.isInternal(request)) {
      return new Response("Forbidden", { status: 403 });
    }

    const url = new URL(request.url);

    if (
      url.pathname === "/presence" &&
      request.method === "GET"
    ) {
      const sockets = this.ctx.getWebSockets();

      return Response.json({
        online: sockets.length > 0,
        connections: sockets.length,
        last_seen_at:
          await this.ctx.storage.get("last_seen_at") || null
      });
    }

    if (
      url.pathname === "/connect" &&
      request.headers.get("Upgrade")?.toLowerCase() ===
        "websocket"
    ) {
      const userId = request.headers.get(
        "X-ChatCore-User-ID"
      );

      if (!isValidId(userId)) {
        return new Response("Invalid user", {
          status: 400
        });
      }

      const pair = new WebSocketPair();
      const [client, server] = Object.values(pair);

      this.ctx.acceptWebSocket(server, [
        `user:${userId}`
      ]);

      server.serializeAttachment({
        userId
      });

      server.send(JSON.stringify({
        type: "presence.connected",
        timestamp: Date.now()
      }));

      return new Response(null, {
        status: 101,
        webSocket: client
      });
    }

    return new Response("Not found", { status: 404 });
  }

  async webSocketMessage(socket, message) {
    if (
      typeof message !== "string" ||
      message.length > 1024
    ) {
      socket.close(1009, "Message too large");
      return;
    }

    let data;

    try {
      data = JSON.parse(message);
    } catch {
      socket.send(JSON.stringify({
        type: "error",
        error: "Invalid JSON"
      }));
      return;
    }

    if (data.type === "ping") {
      socket.send(JSON.stringify({
        type: "pong",
        timestamp: Date.now()
      }));
      return;
    }

    socket.send(JSON.stringify({
      type: "error",
      error: "Unsupported presence event"
    }));
  }

  async webSocketClose(
    socket,
    code,
    reason,
    wasClean
  ) {
    const activeSockets = this.ctx.getWebSockets();

    if (activeSockets.length <= 1) {
      await this.ctx.storage.put(
        "last_seen_at",
        new Date().toISOString()
      );
    }

    try {
      socket.close(code, reason);
    } catch {
      // Ignore close errors.
    }
  }

  async webSocketError(socket) {
    try {
      socket.close(1011, "WebSocket error");
    } catch {
      // Ignore close errors.
    }
  }
}
