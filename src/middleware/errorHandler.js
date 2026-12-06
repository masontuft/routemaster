const VIEWS = { 403: "403", 404: "404", 429: "429" };
const TITLES = { 403: "Access denied", 404: "Not found", 429: "Too many requests" };

// An error the app answers with its own client page. These are expected, so error tracking skips them (app.js).
export function isClientPageError(error) {
    return Object.hasOwn(VIEWS, error.status);
}

// The one place errors are handled. Error details are development-only diagnostics.
export default function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    const status = isClientPageError(error) ? error.status : 500;

    if (status === 500) {
        console.error(error);
    }

    const pageStyle = status === 403 || status === 429 ? "app" : "loud";
    const isDevelopment = String(process.env.NODE_ENV ?? "").trim().toLowerCase() === "development";
    const errorDetails = isDevelopment ? error?.stack ?? String(error) : null;

    res.status(status).render(VIEWS[status] ?? "error", {
        title: TITLES[status] ?? "Error", pageStyle, errorDetails,
    });
}
