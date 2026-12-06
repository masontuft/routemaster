// A request that Express or body-parser refused before the app's own code saw it. One view serves them all, with
// these words. The error's own message is never shown: for a badly encoded path it repeats the path, token and all.
const UNREADABLE = {
    heading: "Bad Request",
    message: "We could not read that request. Check the address, or go back and try again.",
};
const REQUEST_ERRORS = {
    400: UNREADABLE,
    412: UNREADABLE,
    413: { heading: "Too Much Data Sent", message: "That was more than we can accept at once. Go back and send less." },
    415: { heading: "Unsupported Format", message: "We could not read the format your browser sent." },
    416: UNREADABLE,
};

// The statuses with a page of their own. Any other status is treated as a fault on this side: logged, shown as 500.
const VIEWS = {
    400: "request-error",
    403: "403",
    404: "404",
    412: "request-error",
    413: "request-error",
    415: "request-error",
    416: "request-error",
    429: "429",
};
const TITLES = { 403: "Access denied", 404: "Not found", 429: "Too many requests" };

// The client errors that error tracking does not hear about (app.js). Having a page above is not enough: 413 has one
// and is still sent, because the app's own size and field limits cause it, so it shows when a form outgrows them.
// A new status is sent until it is added here.
const UNTRACKED = new Set([400, 403, 404, 412, 415, 416, 429]);

export function isExpectedClientError(error) {
    return UNTRACKED.has(error.status);
}

// The one place errors are handled. Error details are development-only diagnostics.
export default function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    const status = VIEWS[error.status] ? error.status : 500;

    if (status === 500) {
        console.error(error);
    }

    // One of the app's own limits may be too low, and PostHog may not be set up, so the server log hears of it too.
    // Only the method and body-parser's fixed name for the limit: nothing the request carried.
    if (status === 413) {
        console.warn(`Refused a ${req.method} request as too large (413, ${error.type}).`);
    }

    const pageStyle = status === 403 || status === 429 ? "app" : "loud";
    const isDevelopment = String(process.env.NODE_ENV ?? "").trim().toLowerCase() === "development";
    const errorDetails = isDevelopment ? error?.stack ?? String(error) : null;
    const requestError = REQUEST_ERRORS[status];

    // A static file that fails has already set the file's content type, which would otherwise be kept.
    res.status(status).type("html").render(VIEWS[status] ?? "error", {
        title: requestError?.heading ?? TITLES[status] ?? "Error",
        message: requestError?.message,
        status,
        pageStyle,
        errorDetails,
    });
}
