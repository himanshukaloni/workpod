# TeamHub
Needs Node 20.6+ and MongoDB (local or Atlas).

1. cd server && npm install && cp .env.example .env   (edit .env)
2. npm run dev
3. New terminal: cd client && npm install && npm run dev
4. Open http://localhost:5173 and log in with ADMIN_EMAIL / ADMIN_PASSWORD.

Before going live: add login rate limiting, HTTPS and password reset.
The dev proxy only works locally; in production serve client/dist and /api from the same domain.
