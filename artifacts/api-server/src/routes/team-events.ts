import { Router, type IRouter } from "express";
import { requireTeam, requireTeamWorkspace } from "../lib/team-auth";
import { subscribeTeamEvent, type TeamEventResource } from "../lib/team-events";
import { canOpenCompanyModule } from "../lib/team-permissions";

const router: IRouter = Router();

function stream(res: import("express").Response, subscribe: (send: (event: { resource: string; revision: number }) => void) => () => void) {
  res.status(200).set({
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "private, no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no",
    "X-Content-Type-Options": "nosniff",
  });
  res.flushHeaders();
  res.write("retry: 3000\n\n");
  res.write(": connected\n\n");
  const unsubscribe = subscribe(event => {
    if (res.destroyed || res.writableEnded) return;
    res.write(`data: ${JSON.stringify({ resource: event.resource, revision: event.revision })}\n\n`);
  });
  const heartbeat = setInterval(() => {
    if (!res.destroyed && !res.writableEnded) res.write(": keepalive\n\n");
  }, 20_000);
  const close = () => {
    clearInterval(heartbeat);
    unsubscribe();
  };
  res.on("close", close);
}

router.get("/team/workspaces/:workspaceId/events", async (req, res): Promise<void> => {
  const scope = await requireTeamWorkspace(req, res);
  if (!scope) return;
  stream(res, send => subscribeTeamEvent(scope.ownerId, scope.workspaceId, "papers", send));
});

router.get("/team/updates/:resource/events", async (req, res): Promise<void> => {
  const identity = await requireTeam(req, res);
  if (!identity) return;
  const resource = req.params.resource;
  if (!["matching", "costing", "loom-shed", "yarn-library"].includes(resource)) {
    res.sendStatus(404); return;
  }
  const allowed = resource === "yarn-library"
    ? true
    : canOpenCompanyModule(identity.role, resource === "loom-shed" ? "loom-shed" : resource);
  if (!allowed) { res.status(403).json({ error: "This account cannot subscribe to the selected workspace." }); return; }
  const workspaceId = resource === "matching" ? "matching" : resource === "loom-shed" ? "loom-shed" : resource === "yarn-library" ? "yarn-library" : "costing";
  stream(res, send => subscribeTeamEvent(identity.ownerId, workspaceId, resource as TeamEventResource, send));
});

export default router;
