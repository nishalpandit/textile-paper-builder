import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export type DesktopProof = {
  userId: string;
  sessionId: string;
  purpose: "desktop-grant" | "desktop-session";
  exp: number;
  challenge?: string;
  nonce: string;
};

function signingKey() {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 16) throw new Error("Desktop session signing is not configured.");
  return key;
}

export function signDesktopProof(input: Omit<DesktopProof, "nonce">) {
  const payload = Buffer.from(JSON.stringify({ ...input, nonce: randomUUID() })).toString("base64url");
  const signature = createHmac("sha256", signingKey()).update(`textile-desktop-v1:${payload}`).digest("base64url");
  return `${payload}.${signature}`;
}

export function readDesktopProof(token: string, purpose: DesktopProof["purpose"]): DesktopProof | null {
  if (token.length > 4096) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, signature] = parts;
  const expected = createHmac("sha256", signingKey()).update(`textile-desktop-v1:${payload}`).digest();
  const supplied = Buffer.from(signature, "base64url");
  if (supplied.length !== expected.length || !timingSafeEqual(expected, supplied)) return null;
  try {
    const proof = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as DesktopProof;
    if (proof.purpose !== purpose || !Number.isFinite(proof.exp) || proof.exp <= Date.now()
      || typeof proof.userId !== "string" || typeof proof.sessionId !== "string"
      || typeof proof.nonce !== "string") return null;
    return proof;
  } catch {
    return null;
  }
}

export const desktopChallenge = (verifier: string) => createHash("sha256").update(verifier).digest("base64url");
