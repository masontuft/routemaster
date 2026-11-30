import * as AppSetting from "../models/appSetting.js";
import * as Company from "../models/company.js";
import { companyOf } from "../utils/company.js";
import { validateCompanyPhone } from "../utils/companyInput.js";

async function settingsPage(req, res, { notice = null, errors = [], phone = undefined, status = 200 } = {}) {
    const companyId = companyOf(req);
    const [allowTentative, company] = await Promise.all([
        AppSetting.allowsTentativeBooking(req.app.locals.db, companyId),
        Company.findById(req.app.locals.db, companyId),
    ]);
    res.status(status).render("admin/settings", {
        title: "Scheduling Settings", allowTentative, companyPhone: phone ?? company.phone ?? "", notice, errors,
    });
}

export async function show(req, res) {
    await settingsPage(req, res);
}

// An unchecked checkbox sends nothing, so anything other than "1" means off.
export async function update(req, res) {
    const companyPhone = validateCompanyPhone(req.body.companyPhone);

    if (companyPhone.error) {
        return settingsPage(req, res, { errors: [companyPhone.error], phone: companyPhone.phone, status: 400 });
    }

    const value = req.body.allowTentative === "1" ? "on" : "off";
    const companyId = companyOf(req);
    await AppSetting.set(req.app.locals.db, companyId, "allow_tentative_booking", value, req.session.user.id);
    await Company.updatePhone(req.app.locals.db, companyId, companyPhone.phone);
    await settingsPage(req, res, { notice: "Settings saved." });
}
