import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import ensureCustomer from "../middleware/ensureCustomer.js";
import * as Requests from "../controllers/requests.js";
import * as Properties from "../controllers/properties.js";
import * as Reviews from "../controllers/reviews.js";

const router = Router();

router.use(["/requests", "/properties"], requireRole("customer"), ensureCustomer);

router.get("/requests", Requests.list);
router.get("/requests/new", Requests.showNew);
router.post("/requests", Requests.create);
router.get("/requests/:id", Requests.show);
router.get("/requests/:id/edit", Requests.showEdit);
router.post("/requests/:id/edit", Requests.update);
router.post("/requests/:id/cancel", Requests.cancel);
router.post("/requests/:id/confirm", Requests.confirm);
router.get("/requests/:id/review", Reviews.showForm);
router.post("/requests/:id/review", Reviews.save);
router.post("/requests/:id/review/delete", Reviews.remove);
router.get("/properties/new", Properties.showNew);
router.post("/properties", Properties.create);

export default router;
