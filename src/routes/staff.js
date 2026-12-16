import { Router } from "express";
import { requireRole } from "../middleware/auth.js";
import * as Staff from "../controllers/staff.js";
import * as Moderation from "../controllers/moderation.js";
import * as Areas from "../controllers/areas.js";
import * as DayBoard from "../controllers/dayBoard.js";

const router = Router();

router.use("/staff", requireRole("owner", "dispatcher"));

router.get("/staff", Staff.dashboard);
router.get("/staff/requests", Staff.listRequests);
router.get("/staff/requests/:id", Staff.showRequest);
router.post("/staff/requests/:id/status", Staff.changeStatus);
router.post("/staff/requests/:id/confirm", Staff.confirmTentative);
router.post("/staff/requests/:id/referrer", Staff.setReferrer);
// Name and street are the keys customers are matched on, so only the owner changes them (src/utils/permissions.js).
router.get("/staff/requests/:id/edit", requireRole("owner"), Staff.showHeldEdit);
router.post("/staff/requests/:id/edit", requireRole("owner"), Staff.updateHeld);
router.get("/staff/requests/:id/match", Staff.showMatch);
router.post("/staff/requests/:id/match", Staff.matchExisting);
router.post("/staff/requests/:id/match/new", Staff.matchNew);
router.post("/staff/requests/:id/match/add-property", Staff.matchAddProperty);
router.get("/staff/customers", Staff.listCustomers);
router.get("/staff/customers/:id", Staff.showCustomer);
router.get("/staff/customers/:id/edit", Staff.showCustomerEdit);
router.post("/staff/customers/:id/edit", Staff.updateCustomer);
router.get("/staff/customers/:id/delete", Staff.showCustomerDelete);
router.post("/staff/customers/:id/delete", Staff.deleteCustomer);
router.post("/staff/customers/:id/properties", Staff.addProperty);
router.get("/staff/properties", Staff.listProperties);
router.get("/staff/properties/:id/edit", Staff.showPropertyEdit);
router.post("/staff/properties/:id/edit", Staff.updateProperty);
router.post("/staff/customers/:id/links", Staff.createLink);
router.post("/staff/customers/:id/links/:linkId/revoke", Staff.revokeLink);
router.get("/staff/areas", Areas.list);
router.post("/staff/areas", Areas.create);
router.post("/staff/areas/cities", Areas.setCities);
router.post("/staff/areas/calendar/days", Areas.editCalendarDay);
router.post("/staff/areas/calendar/assign", Areas.assignCalendarDays);
router.get("/staff/areas/:id", Areas.show);
router.post("/staff/areas/:id", Areas.rename);
router.post("/staff/areas/:id/days", Areas.addDays);
router.post("/staff/areas/:id/days/delete", Areas.removeDay);
router.get("/staff/day-board", DayBoard.show);
router.post("/staff/day-board/schedule", DayBoard.schedule);
router.post("/staff/day-board/pencil", DayBoard.pencilIn);
router.post("/staff/day-board/areas", DayBoard.editAreaDay);
router.get("/staff/reviews", Moderation.listReviews);
router.post("/staff/reviews/:id/hide", Moderation.hideReview);
router.post("/staff/reviews/:id/restore", Moderation.restoreReview);
router.post("/staff/reviews/:id/delete", requireRole("owner"), Moderation.deleteReview);
router.get("/staff/messages", Moderation.listMessages);
router.get("/staff/messages/:id", Moderation.showMessage);
router.post("/staff/messages/:id/reply", Moderation.replyMessage);

export default router;
