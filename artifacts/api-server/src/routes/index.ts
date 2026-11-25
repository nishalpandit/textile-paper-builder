import { Router, type IRouter } from "express";
import healthRouter from "./health";
import accountRouter from "./account";
import teamRouter from "./team";
import loomShedRouter from "./loom-shed";

const router: IRouter = Router();

router.use(healthRouter);
router.use(accountRouter);
router.use(teamRouter);
router.use(loomShedRouter);

export default router;
