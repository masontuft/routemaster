import crypto from "node:crypto";
import { isProduction } from "../utils/env.js";

const HSTS_SIX_MONTHS = "max-age=15552000";

// No inline scripts or styles, so the policy needs no 'unsafe-inline'. The only inline script is the
// development reload snippet, which carries the per-request nonce.
//
// With session replay configured (app.locals.replay), the browser may also send data to PostHog and start the SDK's
// compression worker from a blob: URL. Scripts still come from this server only.
function policy(nonce, replay) {
    const directives = [
        "default-src 'self'",
        `script-src 'self' 'nonce-${nonce}'`,
        "style-src 'self'",
        "img-src 'self' data:",
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'none'",
    ];

    if (replay) {
        directives.push(`connect-src 'self' ${replay.origins.join(" ")}`, "worker-src 'self' blob:");
    }

    return directives.join("; ");
}

export default function securityHeaders(req, res, next) {
    const nonce = crypto.randomBytes(16).toString("base64");
    res.locals.cspNonce = nonce;

    res.set({
        "Content-Security-Policy": policy(nonce, req.app.locals.replay),
        "X-Content-Type-Options": "nosniff",
        "X-Frame-Options": "DENY",
        "Referrer-Policy": "same-origin",
        "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
        "Cross-Origin-Opener-Policy": "same-origin",
    });

    // Only over HTTPS: Render terminates TLS in production, and local development is plain HTTP.
    if (isProduction()) {
        res.set("Strict-Transport-Security", HSTS_SIX_MONTHS);
    }

    next();
}
