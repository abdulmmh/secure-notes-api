# Secure Notes API

REST API for a note-taking platform with JWT authentication and role-based access control (user / admin).

- **Live API:** https://secure-notes-api-n1c2.onrender.com
- **Live site:** https://srnotes.netlify.app
- **Frontend repo:** https://github.com/abdulmmh/secure-notes-frontend

> The API is hosted on Render's free tier. After 15 minutes of inactivity it sleeps, so the first request can take 30-60 seconds.

## Stack

Node.js, Express 5, MongoDB with Mongoose, JWT (`jsonwebtoken`), password hashing with `bcryptjs`.

## Roles

| Role  | Can do                                                                                                                |
| ----- | --------------------------------------------------------------------------------------------------------------------- |
| user  | Create, update, delete and list **their own** notes. Write and manage their own posts.                                |
| anyone (no login) | Read posts: the public feed of all posts (newest first) and any user's posts. Posts are public. |
| admin | Everything a user can, plus: list **all** users and manage them (add, update, delete), and view **everyone's** notes. |

## Run locally

```bash
npm install
cp .env.example .env   # then fill in the values
npm run seed           # optional demo data (WARNING: wipes users, notes and posts)
npm run dev
```

Environment variables:

| Name             | Description                |
| ---------------- | -------------------------- |
| `PORT`           | Server port (default 5000) |
| `MONGO_URI`      | MongoDB connection string  |
| `JWT_SECRET`     | Secret used to sign tokens |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d`  |

Demo accounts after seeding (password for all: `Password123`):

- Admin: `admin@example.com`
- User: `rahim@example.com`, `karim@example.com`, `salma@example.com`

## API

All routes need the header `Authorization: Bearer <token>`, except register, login and the two public post routes (`GET /api/posts` and `GET /api/posts/user/:userId`).
Every list endpoint is paginated with `?page=1&limit=10` (limit max 50).
Errors are always JSON: `{ "message": "..." }`.

**Auth**

| Method | Route                | Notes                                      |
| ------ | -------------------- | ------------------------------------------ |
| POST   | `/api/auth/register` | name, email, password (min 6), interests[] |
| POST   | `/api/auth/login`    | email, password                            |
| GET    | `/api/auth/me`       | current user                               |

**Notes**

| Method | Route            | Notes                             |
| ------ | ---------------- | --------------------------------- |
| GET    | `/api/notes`     | user: own notes, admin: all notes |
| GET    | `/api/notes/:id` | owner or admin                    |
| POST   | `/api/notes`     | title, content                    |
| PUT    | `/api/notes/:id` | owner only                        |
| DELETE | `/api/notes/:id` | owner only                        |

**Users (admin only)**

| Method | Route                        | Notes                                                                   |
| ------ | ---------------------------- | ----------------------------------------------------------------------- |
| GET    | `/api/users`                 | paginated list                                                          |
| GET    | `/api/users/:id`             | single user                                                             |
| POST   | `/api/users`                 | name, email, password, role, interests                                  |
| PUT    | `/api/users/:id`             | any subset of fields                                                    |
| DELETE | `/api/users/:id`             | also deletes the user's notes and posts. Admin cannot delete themselves |
| GET    | `/api/users/group/interests` | users grouped by interest (Aggregation 1)                               |

**Posts**

| Method | Route                     | Notes                                                  |
| ------ | ------------------------- | ------------------------------------------------------ |
| GET    | `/api/posts` | **public**: feed of all posts, newest first, paginated |
| GET    | `/api/posts/user/:userId` | **public**: posts of one user (Aggregation 2) |
| POST   | `/api/posts`              | title, body                                            |
| PUT    | `/api/posts/:id`          | author only                                            |
| DELETE | `/api/posts/:id`          | author only                                            |

## Indexes

Defined with `schema.index` in each model. Only indexes that a query needs:

| Collection | Index                          | Used by                                            |
| ---------- | ------------------------------ | -------------------------------------------------- |
| users      | `{ email: 1 }` unique          | login lookup, unique email                         |
| users      | `{ createdAt: -1 }`            | admin user list (sorted, paginated) |
| users      | `{ interests: 1 }`             | `$match` stage of the interests aggregation        |
| notes      | `{ owner: 1, createdAt: -1 }`  | a user's own note list (filter + sort)             |
| notes      | `{ createdAt: -1 }`            | admin list of all notes (sort)                     |
| posts      | `{ author: 1, createdAt: -1 }` | posts of one user inside `$lookup` (filter + sort) |
| posts      | `{ createdAt: -1 }`            | public feed of all posts, newest first (sort) |

GET-by-id reads (user, note, profile) use MongoDB's default `_id` index.

## Aggregations

1. **Users grouped by interests** (`GET /api/users/group/interests`): one `User.aggregate()` call. `$match` -> `$unwind` -> `$group` -> `$sort` -> `$facet` (page of groups and total count in the same call).
2. **Posts of a user** (`GET /api/posts/user/:userId`): one `User.aggregate()` call with a single `$lookup` into `posts`. The `$lookup` sub-pipeline matches on `author`, sorts by `createdAt` and applies skip/limit, so it uses the `{ author, createdAt }` index. It fetches `limit + 1` posts to compute `hasMore` without an extra count query.