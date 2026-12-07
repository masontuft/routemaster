# API

Routemaster is a server-rendered app, so almost every route returns an HTML page or a redirect. There is no general JSON API.

| Surface | Authentication | Reference |
| --- | --- | --- |
| Browser pages | Session cookie and role; every POST needs a CSRF token | [Endpoints](endpoints.md) |
| Messenger API (two JSON routes) | Batch token in the path | [Messenger API](endpoints.md#messenger-api), [spec](../integrations/sprinkler-messenger.md) |
| Health check | None | `GET /health` |
