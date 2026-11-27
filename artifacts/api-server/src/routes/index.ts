import { Router, type IRouter } from "express";
import adminRouter from "./admin";
import appsRouter from "./apps";
import healthRouter from "./health";
import marketingRouter from "./marketing";
import publicRouter from "./public";
import reviewsRouter from "./reviews";

const router: IRouter = Router();

router.use(healthRouter);
router.use(publicRouter);
router.use(reviewsRouter);
router.use(appsRouter);
router.use(adminRouter);
router.use(marketingRouter);

export default router;
