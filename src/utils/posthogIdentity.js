// The person properties sent to PostHog when someone signs in. An allowlist, so a new field on the user never reaches
// PostHog by accident. The email, name and anything else that identifies a person stays out: the numeric user id is
// the identity, and role and company are enough to segment by.
export function identifyProperties(user) {
    return {
        role: user.role,
        company_id: user.companyId,
    };
}
