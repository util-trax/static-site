import {
  AUDIO_TOKEN_TTL_MS,
  RUN_TOKEN_TTL_MS,
  VAULT_TRACKS,
  getEffectiveReleaseAt,
  hasVaultObject,
  isAllowedOrigin,
  isTrackReleased,
  jsonResponse,
  signToken,
  verifyToken,
} from "../_vault.js";

/**
 * POST /api/vault-unlock
 *   { action: "start_run" }
 *     -> issues a signed runToken + public release/preview availability flags
 *   { action: "unlock", trackId, runToken, vibe, score }
 *     -> checks rolling release date OR signed run criteria, returns short-lived audio token
 */

export async function onRequestPost(context) {
  const { request, env = {} } = context;

  if (!isAllowedOrigin(request, env)) {
    return jsonResponse({ ok: false, error: "forbidden_origin" }, 403);
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ ok: false, error: "invalid_json" }, 400);
  }

  const secret = typeof env.VAULT_SECRET === "string" ? env.VAULT_SECRET.trim() : "";
  const nowMs = Date.now();

  if (body?.action === "start_run") {
    const tracks = {};
    for (const id of Object.keys(VAULT_TRACKS)) {
      tracks[id] = {
        released: isTrackReleased(id, env, nowMs),
        releaseAt: getEffectiveReleaseAt(id, env),
        previewAvailable: await hasVaultObject(env, id),
      };
    }

    if (!secret) {
      return jsonResponse({ ok: true, configured: false, runToken: null, tracks });
    }

    const runToken = await signToken(
      { kind: "run", iat: nowMs, exp: nowMs + RUN_TOKEN_TTL_MS },
      secret
    );
    return jsonResponse({ ok: true, configured: true, runToken, tracks });
  }

  if (body?.action === "unlock") {
    const trackId = typeof body.trackId === "string" ? body.trackId.trim().toLowerCase() : "";
    const meta = VAULT_TRACKS[trackId];
    if (!meta) {
      return jsonResponse({ ok: false, error: "unknown_track" }, 404);
    }

    const released = isTrackReleased(trackId, env, nowMs);
    const previewAvailable = await hasVaultObject(env, trackId);

    if (!secret) {
      return jsonResponse({
        ok: false,
        configured: false,
        released,
        previewAvailable: false,
        reason: "vault_unconfigured",
      }, 503);
    }

    if (!released) {
      const runPayload = await verifyToken(body.runToken, secret, nowMs);
      if (!runPayload || runPayload.kind !== "run") {
        return jsonResponse({ ok: false, reason: "invalid_run_token", released: false }, 403);
      }

      const strictTiming = env.VAULT_STRICT_TIMING !== "0";
      const overrideMinMs = Number(env[`VAULT_MIN_RUN_MS_${trackId.toUpperCase()}`]);
      const minRunMs = Number.isFinite(overrideMinMs) && overrideMinMs >= 0 ? overrideMinMs : meta.minRunMs;
      if (strictTiming && nowMs - runPayload.iat < minRunMs) {
        return jsonResponse({ ok: false, reason: "run_too_short", released: false }, 403);
      }

      if (meta.requireAllVenues && !body.allVenuesCleared) {
        return jsonResponse({ ok: false, reason: "venues_incomplete", released: false }, 403);
      }

      const vibe = Number(body.vibe);
      const score = Number(body.score);
      if (!Number.isFinite(vibe) || vibe < meta.minVibe) {
        return jsonResponse({ ok: false, reason: "vibe_below_threshold", minVibe: meta.minVibe, released: false }, 403);
      }
      if (!Number.isFinite(score) || score < meta.minScore) {
        return jsonResponse({ ok: false, reason: "score_below_threshold", minScore: meta.minScore, released: false }, 403);
      }
    }

    const audioToken = await signToken(
      { kind: "audio", trackId, iat: nowMs, exp: nowMs + AUDIO_TOKEN_TTL_MS },
      secret
    );
    return jsonResponse({
      ok: true,
      configured: true,
      released,
      previewAvailable,
      token: audioToken,
      url: `/api/vault-audio?track=${encodeURIComponent(trackId)}&token=${encodeURIComponent(audioToken)}`,
      expiresInSec: Math.round(AUDIO_TOKEN_TTL_MS / 1000),
    });
  }

  return jsonResponse({ ok: false, error: "invalid_action" }, 400);
}

export function onRequest() {
  return jsonResponse({ ok: false, error: "method_not_allowed" }, 405, { Allow: "POST" });
}
