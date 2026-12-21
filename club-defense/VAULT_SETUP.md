# ÜTIL // Club Defense — Vault & Rolling Release Setup

Unreleased vault previews (`TANK`, `CORRODED`) are **never** stored in `club-defense/audio/` or committed to git. Instead, they live in a private Cloudflare R2 bucket and stream only through signed HMAC-SHA256 tokens issued by Cloudflare Pages Functions (`/api/vault-unlock` → `/api/vault-audio`).

## 1. Create a Private R2 Bucket & Upload Preview Cuts

1. In **Cloudflare Dashboard → R2**, create a **private** bucket (e.g., `util-club-vault`). Keep public access **disabled**.
2. Encode ~60s preview cuts (128–160 kbps CBR MP3) — not full masters — and upload them at these exact object keys:
   - `vault/tank-preview.mp3`
   - `vault/corroded-preview.mp3`

## 2. Bind R2 & Add Secret Env Vars in Cloudflare Pages

In **Workers & Pages → your project → Settings**:

- **Bindings → R2 bucket binding:**
  - Variable name: `VAULT_BUCKET`
  - Bucket: `util-club-vault`
- **Environment variables (Secret):**
  - `VAULT_SECRET` — generate 32+ random bytes (e.g. `openssl rand -hex 32`). Never commit this value.
- **Optional environment variables:**
  - `VAULT_ALLOWED_ORIGINS` — comma-separated extra preview origins (same-origin is allowed automatically).
  - `VAULT_RELEASE_OVERRIDES` — JSON map to flip/adjust rolling release dates without a commit, e.g.:
    ```json
    {"tank":"2026-12-25T08:00:00Z","corroded":"2027-01-29T08:00:00Z"}
    ```
  - `VAULT_STRICT_TIMING` — set to `"0"` temporarily while QA testing instant unlocks.

## 3. Rolling Release Flip (Dec 25 & Beyond)

- Once `Date.now() >= releaseAt` (default `tank`: `2026-12-25T08:00:00Z`), `/api/vault-unlock` and `/api/vault-audio` automatically open the track without requiring a run token, and the title screen flips `TANK` from `DEC 25` to `LIVE`.
- To promote `CORRODED` (or add a future single), upload its preview key to R2, add/update its entry in `functions/_vault.js` and `club-defense/src/levels.js`, and optionally swap the released track's full MP3 into `club-defense/audio/` once live on DSPs.
