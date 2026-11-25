import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import { nativeAccountRouter } from "./routes/account";
import { nativeLoomRouter } from "./routes/loom-shed";
import { nativeModuleRouter } from "./routes/company-modules";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import {
  CLERK_PROXY_PATH, clerkProxyMiddleware, getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(cors({ credentials: true, origin: true }));
// Larger, bounded Loom Shed configuration documents; other APIs retain the
// standard JSON body limit. Native proof routes must precede Clerk middleware.
app.use(["/api/team/loom-shed", "/api/desktop/loom-shed", "/api/team/modules", "/api/desktop/modules", "/api/team/yarn-catalogue"], express.json({ limit: "5mb" }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
// Native proofs are authenticated by the dedicated desktop protocol, not by
// Clerk's browser-cookie/JWT parser. Browser account routes still use Clerk.
app.use("/api", nativeAccountRouter);
app.use("/api", nativeLoomRouter);
app.use("/api", nativeModuleRouter);
app.use(clerkMiddleware((req) => ({
  publishableKey: publishableKeyFromHost(
    getClerkProxyHost(req) ?? "",
    process.env.CLERK_PUBLISHABLE_KEY,
  ),
})));

app.use("/api", router);

export default app;
