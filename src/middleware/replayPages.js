// Which pages may load the session replay script. A page is recorded only if its view is listed here, so a new page
// is private until someone adds it. Text, inputs and attributes are masked in the browser (public/js/replay.js);
// this list keeps the SDK off pages where masking is not enough protection.
//
// Never list: the pages with a secret in their URL (password reset, staff invitation, customer link), the link batch
// result (live links and a CSV of names and phones inside a data: URL) or the staged Messenger batch (the batch
// token as a link and a QR code).
export const RECORDED_VIEWS = new Set([
    // Public pages
    "home",
    "services",
    "company/home",
    "contact/form",
    "contact/thanks",
    "login",
    "register",
    "schedule/identify",
    "schedule/date",
    "schedule/thanks",
    "reviews/index",
    // Signed-in customer pages, and the account pages every signed-in user has
    "requests/index",
    "requests/new",
    "requests/show",
    "requests/edit",
    "reviews/form",
    "properties/new",
    "account/email",
    "account/password",
    // Staff pages
    "staff/index",
    "staff/area",
    "staff/areas",
    "staff/customer",
    "staff/customer-delete",
    "staff/customer-edit",
    "staff/customers",
    "staff/day-board",
    "staff/link-batch-new",
    "staff/match",
    "staff/message",
    "staff/messages",
    "staff/messenger-batch",
    "staff/messenger-batch-new",
    "staff/messenger-batches",
    "staff/property-edit",
    "staff/rebooking",
    "staff/request",
    "staff/requests",
    "staff/reviews",
    "staff/route",
    "admin/audit",
    "admin/clear",
    "admin/clear-confirm",
    "admin/import",
    "admin/import-batch",
    "admin/import-mapping",
    "admin/import-preview",
    "admin/service-type-form",
    "admin/service-types",
    "admin/settings",
    "admin/user-invite",
    "admin/user-new",
    "admin/users",
]);

export function isRecorded(view, values = {}) {
    // The customer page shows a newly made scheduling link once, and that view of it is not recorded.
    // `?.` because a caller may pass null: the default above only covers a missing argument.
    return RECORDED_VIEWS.has(view) && !values?.newLink;
}

// Sets res.locals.replayPage for every render, from the view being rendered rather than the URL: one URL can render a
// form, a result or an error.
export default function replayPages(req, res, next) {
    const render = res.render;

    res.render = function renderWithReplayFlag(view, values, callback) {
        res.locals.replayPage = isRecorded(view, values);
        return render.call(this, view, values, callback);
    };

    next();
}
