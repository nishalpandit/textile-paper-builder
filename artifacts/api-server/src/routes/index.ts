import { Router, type IRouter } from "express";
import healthRouter from "./health";
import accountRouter from "./account";
import teamRouter from "./team";
import loomShedRouter from "./loom-shed";
import companyModuleRouter from "./company-modules";
import teamEventsRouter from "./team-events";

const router: IRouter = Router();

router.use(healthRouter);
router.use(accountRouter);
router.use(teamRouter);
router.use(loomShedRouter);
router.use(companyModuleRouter);
router.use(teamEventsRouter);

export default router;
