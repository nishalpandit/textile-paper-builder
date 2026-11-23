import { Router, type IRouter } from "express";
import { clerkClient, getAuth } from "@clerk/express";
import {
  AuthorizeDesktopBody, AuthorizeDesktopResponse, ExchangeDesktopGrantBody,
  ExchangeDesktopGrantResponse, GetDesktopSessionResponse, GetMainAccountResponse,
} from "@workspace/api-zod";
import { desktopChallenge, readDesktopProof, signDesktopProof } from "../lib/desktop-proof";
import { getClerkProxyHost } from "../middlewares/clerkProxyMiddleware";

const router: IRouter = Router();
export const nativeAccountRouter: IRouter = Router();
const base64url43 = /^[A-Za-z0-9_-]{43}$/;
const day = 24 * 60 * 60_000;

export async function accountForSession(userId: string, sessionId: string) {
  const client = clerkClient;
  const session = await client.sessions.getSession(sessionId);
  if (session.status !== "active" || session.userId !== userId) return null;
  const user = await client.users.getUser(userId);
  if (user.banned || user.locked) return null;
  const email = user.emailAddresses.find(item => item.id === user.primaryEmailAddressId);
  if (!email || email.verification?.status !== "verified") return null;
  // Profile metadata supplies display information only, never access rights.
  const profileName = user.unsafeMetadata?.fullName;
  return {
    id: user.id,
    name: (typeof profileName === "string" ? profileName.trim().slice(0, 80) : "")
      || [user.firstName, user.lastName].filter(Boolean).join(" ") || "Designer",
    email: email.emailAddress,
  };
}

router.use(["/account", "/desktop"], (_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  next();
});
nativeAccountRouter.use("/desktop", (_req, res, next) => {
  res.set({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer" });
  next();
});

router.get("/account/me", async (req, res): Promise<void> => {
  const auth = getAuth(req);
  if (!auth.userId || !auth.sessionId) { res.status(401).json({ error: "Log in to your main account." }); return; }
  try {
    const user = await accountForSession(auth.userId, auth.sessionId);
    if (!user) { res.status(401).json({ error: "Verify your email and sign in again." }); return; }
    res.json(GetMainAccountResponse.parse(user));
  } catch {
    req.log.warn("Main account verification is unavailable");
    res.status(503).json({ error: "Account verification is temporarily unavailable. Try again." });
  }
});

router.post("/desktop/authorize", async (req, res): Promise<void> => {
  const auth = getAuth(req);
  if (!auth.userId || !auth.sessionId) { res.status(401).json({ error: "Sign in before connecting a computer." }); return; }
  const parsed = AuthorizeDesktopBody.safeParse(req.body);
  if (!parsed.success || !base64url43.test(parsed.data.challenge) || !base64url43.test(parsed.data.state)) {
    res.status(400).json({ error: "The desktop connection request is invalid." }); return;
  }
  try {
    if (!req.headers.origin || new URL(req.headers.origin).host !== getClerkProxyHost(req)) {
      res.status(403).json({ error: "Connect from this application's sign-in page." }); return;
    }
    const user = await accountForSession(auth.userId, auth.sessionId);
    if (!user) { res.status(401).json({ error: "Verify your account before connecting." }); return; }
    const code = signDesktopProof({
      userId: user.id, sessionId: auth.sessionId, purpose: "desktop-grant",
      challenge: parsed.data.challenge, exp: Date.now() + 90_000,
    });
    const redirect = new URL(`http://127.0.0.1:${parsed.data.port}/callback`);
    redirect.searchParams.set("state", parsed.data.state);
    redirect.searchParams.set("code", code);
    res.json(AuthorizeDesktopResponse.parse({ redirectUrl: redirect.href }));
  } catch {
    req.log.warn("Desktop connection approval is unavailable");
    res.status(503).json({ error: "The desktop connection could not be approved. Please retry." });
  }
});

nativeAccountRouter.post("/desktop/exchange", async (req, res): Promise<void> => {
  const parsed = ExchangeDesktopGrantBody.safeParse(req.body);
  if (!parsed.success || !base64url43.test(parsed.data.verifier)) {
    res.status(400).json({ error: "Invalid desktop proof." }); return;
  }
  try {
    const proof = readDesktopProof(parsed.data.code, "desktop-grant");
    if (!proof || proof.challenge !== desktopChallenge(parsed.data.verifier)) {
      res.status(401).json({ error: "This connection expired. Start sign-in again in the Windows app." }); return;
    }
    const user = await accountForSession(proof.userId, proof.sessionId);
    if (!user) { res.status(401).json({ error: "This account session is no longer active." }); return; }
    const expiresAt = Date.now() + 30 * day;
    const token = signDesktopProof({
      userId: user.id, sessionId: proof.sessionId, purpose: "desktop-session", exp: expiresAt,
    });
    res.json(ExchangeDesktopGrantResponse.parse({
      user, token, expiresAt, offlineUntil: Date.now() + 7 * day,
    }));
  } catch {
    req.log.warn("Desktop proof verification is unavailable");
    res.status(503).json({ error: "The sign-in service is unavailable. Please retry." });
  }
});

nativeAccountRouter.get("/desktop/session", async (req, res): Promise<void> => {
  const token = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : "";
  if (!token) { res.status(401).json({ error: "Sign in from the Windows app." }); return; }
  try {
    const proof = readDesktopProof(token, "desktop-session");
    if (!proof) { res.status(401).json({ error: "Your session expired. Please log in again." }); return; }
    const user = await accountForSession(proof.userId, proof.sessionId);
    if (!user) { res.status(401).json({ error: "Your session is no longer active." }); return; }
    res.json(GetDesktopSessionResponse.parse({
      user, token, expiresAt: proof.exp, offlineUntil: Math.min(proof.exp, Date.now() + 7 * day),
    }));
  } catch {
    req.log.warn("Desktop session revalidation is unavailable");
    res.status(503).json({ error: "Account verification is unavailable." });
  }
});

export default router;
