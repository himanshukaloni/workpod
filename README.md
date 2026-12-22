
# Workpod

A team workspace where members join communities and track assigned work.

## Features
- Register and log in
- Community creation with super admin approval
- Join requests that leaders accept or reject
- Task board: Assigned work, Working, Done
- Drag and drop (long press on phones)

## Roles
| Role | Can do |
|---|---|
| Member | Join communities and move their own tasks |
| Community leader | Manage join requests, assign and move tasks |
| Super admin | Manage all communities, tasks and users |

## Tech stack
MongoDB, Express, React (Vite), Node.js

## Run locally
Requires Node 20.6+ and MongoDB.

```bash
cd server
npm install
cp .env.example .env   # then edit .env
npm run dev
```

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open http://localhost:5173

## Environment variables
| Name | Purpose |
|---|---|
| MONGO_URI | MongoDB connection string |
| JWT_SECRET | Long random string for login tokens |
| ADMIN_EMAIL | First super admin's email |
| ADMIN_PASSWORD | First super admin's password |
| CLIENT_URL | Address of the website |
| PORT | Server port (often set by the host) |

## Deploy (Render + MongoDB Atlas)
1. Create a MongoDB Atlas cluster and copy its connection string.
2. Push the project to GitHub. Never commit `.env`.
3. Create a Web Service on Render from the repository.
4. Build command:
   `cd client && npm install --include=dev && npm run build && cd ../server && npm install`
5. Start command: `cd server && npm start`
6. Add the environment variables in Render.
7. In Atlas, allow your server's IP addresses under Network Access.

## Before real users
- Add rate limiting to login and registration
<<<<<<< HEAD
- Add password reset
=======
- Add password reset
>>>>>>> origin/master
