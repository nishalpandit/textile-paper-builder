import { pool } from "@workspace/db";

export type TeamEventResource = "papers" | "matching" | "costing" | "loom-shed" | "yarn-library";
export type TeamEvent = {
  ownerId: string;
  workspaceId: string;
  resource: TeamEventResource;
  revision: number;
};

const channel = "textile_team_changes";
const subscribers = new Map<string, Set<(event: TeamEvent) => void>>();
let listening = false;
let connecting: Promise<void> | null = null;

function retryListener() {
  if (subscribers.size) setTimeout(() => { void ensureListener().catch(() => undefined); }, 2000).unref();
}

function topic(ownerId: string, workspaceId: string, resource: TeamEventResource) {
  return JSON.stringify([ownerId, workspaceId, resource]);
}

function receive(payload: string | undefined) {
  if (!payload) return;
  try {
    const event = JSON.parse(payload) as TeamEvent;
    if (!event || typeof event.ownerId !== "string" || typeof event.workspaceId !== "string"
      || !["papers", "matching", "costing", "loom-shed", "yarn-library"].includes(event.resource)
      || !Number.isSafeInteger(event.revision) || event.revision < 0) return;
    for (const send of subscribers.get(topic(event.ownerId, event.workspaceId, event.resource)) ?? []) send(event);
  } catch {
    // Notifications only cause a fresh, authenticated GET; they never carry
    // user documents, session credentials, or other private content.
  }
}

async function ensureListener() {
  if (!subscribers.size) return;
  if (listening) return;
  if (connecting) return connecting;
  connecting = (async () => {
    const client = await pool.connect();
    try {
      client.on("notification", message => {
        if (message.channel === channel) receive(message.payload);
      });
      client.on("error", error => {
        listening = false;
        client.release(true);
        retryListener();
        void error;
      });
      await client.query(`LISTEN ${channel}`);
      listening = true;
      // Keep this one pool connection checked out as the PostgreSQL listener.
    } catch (error) {
      listening = false;
      client.release(true);
      throw error;
    }
  })().catch(error => {
    retryListener();
    throw error;
  }).finally(() => { connecting = null; });
  return connecting;
}

export async function publishTeamEvent(event: TeamEvent) {
  try {
    await pool.query("SELECT pg_notify('textile_team_changes', $1)", [JSON.stringify(event)]);
  } catch {
    // Sync still has revision checks and periodic reconnect polling. Realtime
    // is an enhancement; a notification outage must not undo a committed save.
  }
}

export function subscribeTeamEvent(ownerId: string, workspaceId: string, resource: TeamEventResource, send: (event: TeamEvent) => void) {
  const key = topic(ownerId, workspaceId, resource);
  const senders = subscribers.get(key) ?? new Set();
  senders.add(send);
  subscribers.set(key, senders);
  void ensureListener().catch(() => undefined);
  return () => {
    senders.delete(send);
    if (!senders.size) subscribers.delete(key);
  };
}
