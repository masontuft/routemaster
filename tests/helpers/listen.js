// Starts a test server on the loopback address, the one supertest connects to. Without a host the server binds every
// address, and macOS can then pick a port another program already holds on 127.0.0.1. That program, being the more
// specific listener, receives the test's requests.
export function listen(application) {
    return new Promise((resolve) => {
        const started = application.listen(0, "127.0.0.1", () => {
            resolve(started);
        });
    });
}
