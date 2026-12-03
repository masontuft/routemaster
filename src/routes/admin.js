import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as Admin from "../controllers/admin.js";
import * as Clear from "../controllers/clear.js";
import * as Settings from "../controllers/settings.js";

const router = Router();

router.use("/admin", requireRole("owner"));

router.get("/admin/users", Admin.listUsers);
router.get("/admin/audit", Admin.showAudit);
router.get("/admin/users/new", Admin.showNewUser);
router.post("/admin/users", Admin.createUser);
router.get("/admin/users/invite", Admin.showInviteUser);
router.post("/admin/users/invite", Admin.inviteUser);
router.post("/admin/users/:id/invite", Admin.resendInvite);
router.post("/admin/users/:id/role", Admin.changeRole);
router.post("/admin/users/:id/email", Admin.changeEmail);
router.get("/admin/service-types", Admin.listServiceTypes);
router.get("/admin/service-types/new", Admin.showNewServiceType);
router.post("/admin/service-types", Admin.createServiceType);
router.get("/admin/service-types/:id/edit", Admin.showEditServiceType);
router.post("/admin/service-types/:id", Admin.updateServiceType);
router.get("/admin/settings", Settings.show);
router.post("/admin/settings", Settings.update);
router.get("/admin/clear", Clear.showClear);
router.get("/admin/clear/batches/:id", Clear.showClearBatch);
router.post("/admin/clear/batches/:id", Clear.clearBatch);
router.get("/admin/clear/all", Clear.showClearAll);
router.post("/admin/clear/all", Clear.clearAll);

export default router;
