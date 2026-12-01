# ReUseGo deployment

The application can be deployed as a Vite static frontend on Vercel, an Express API on Render, and a MongoDB database on Atlas. Deployment is not performed by this guide.

## 1. MongoDB Atlas

Use the existing Atlas database and database name in the connection URI; do not run seed or migration commands as part of deployment. Create a database user with only the permissions the app needs, and add the Render service's outbound IP addresses to the Atlas network access list. Keep the URI only in Render's environment settings. Percent-encode special characters in the database username or password.

## 2. Render backend

The root [render.yaml](../render.yaml) is a Render Blueprint for the API:

- Runtime: Node.js
- Root directory: `server`
- Build command: `npm ci`
- Start command: `npm start`
- Health check: `/api/ready`
- Bind address and port: `0.0.0.0` and Render's `PORT`
- Express trusts one Render proxy hop for client IP/rate-limit handling (`trust proxy: 1`), not all proxies

In Render, connect the GitHub repository and create the service from `render.yaml`. Set these environment variables:

| Name | Value |
| --- | --- |
| `NODE_ENV` | `production` |
| `MONGODB_URI` | Atlas connection URI for the existing database |
| `JWT_SECRET` | Render-generated secret (at least 32 characters) |
| `CLIENT_ORIGIN` | Exact deployed Vercel origin, e.g. `https://reusego.vercel.app` |

Render supplies `PORT`; do not set it manually. The API binds to `0.0.0.0` before it attempts the database connection, so a delayed Atlas connection does not prevent the HTTP port from opening. To allow multiple fixed frontend domains, use `CLIENT_ORIGINS` with comma-separated HTTPS origins instead of `CLIENT_ORIGIN`. Do not use wildcard origins or include paths/trailing slashes. The backend rejects invalid production origins at startup. `/api/health` checks service health; `/api/ready` additionally requires MongoDB to be connected and returns 503 until it is ready. MongoDB connection errors are logged with troubleshooting hints but never include the URI or credentials.

## 3. Vercel frontend

Import the same GitHub repository into Vercel and set:

- Root directory: `client`
- Framework preset: Vite
- Install command: `npm ci`
- Build command: `npm run build`
- Output directory: `dist`
- Node.js version: 22.x

Set this environment variable for Production (and Preview only if those deployments should use this API):

| Name | Value |
| --- | --- |
| `VITE_API_URL` | `https://<your-render-service>.onrender.com/api` |

The `/api` suffix is required by the existing API route convention and is normalized by the client service. `VITE_API_URL` is public build-time configuration; never put passwords, tokens, database URIs, or other secrets in any `VITE_*` variable. The [Vercel rewrite](../client/vercel.json) sends client-side routes to `index.html`, so refreshing dashboard URLs continues to use React Router.

## 4. CORS and deployment order

1. Create the Vercel project and Render service so both production hostnames are known. If Vercel requires an initial build before showing its domain, a temporary `VITE_API_URL` is sufficient; replace it before accepting traffic.
2. Set Render's `CLIENT_ORIGIN` to the exact Vercel production origin and configure its Atlas URI and JWT secret.
3. Set Vercel's `VITE_API_URL` to the actual Render API URL ending in `/api`.
4. Deploy/redeploy both services with those values.
5. Check `https://<your-render-service>.onrender.com/api/ready` and test login and a refreshed protected route on the Vercel domain.

The development CORS defaults continue to allow localhost on ports 5173/5174 and 127.0.0.1 on those ports. Production CORS accepts only explicitly configured exact HTTPS origins.

## 5. Secrets and Admin setup

`.env` files are ignored by Git; only placeholder `.env.example` files are tracked. Check that no real environment file is staged before committing. `VITE_*` values are shipped to browsers and must be treated as public.

Public registration rejects the `ADMIN` role. The interactive `npm run admin:setup` CLI is disabled when `NODE_ENV=production`; it is not an HTTP endpoint. Use that CLI only with a development database. Do not bypass the production guard by targeting the production database from a development process, and do not add a public Admin registration or password-reset route.
