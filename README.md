# ReUseGo

**A role-based waste pickup and recycling management platform**

ReUseGo connects customers who have recyclable materials with collectors and recycling centers. Customers can request and track pickups, collectors coordinate collections, centers record and process received material, and administrators oversee partner verification and platform activity.

| | |
|---|---|
| Live application | [re-use-go.vercel.app](https://re-use-go.vercel.app) |
| Source code | [Akasapu-Pallavi/ReUseGo](https://github.com/Akasapu-Pallavi/ReUseGo) |
| Author | **Akasapu Pallavi** |

## The problem

Recyclable materials can be difficult to route from a household to a collector and then to a processing center. ReUseGo provides a shared workflow for creating pickup requests, coordinating collection, recording intake, and tracking recycling activity, with access controlled by user role.

## Features

### CUSTOMER

- Register, sign in, and manage a customer profile.
- Save, edit, remove, and choose a default pickup address.
- Browse available waste categories and their pickup guidance.
- Create a pickup request with an address, material, estimated weight, preferred date and time slot, and optional notes.
- Review the estimated value before submitting; the final value is confirmed after collection and weighing.
- View current and past pickups, follow request status, and cancel eligible requests.
- See pickup totals and an estimated diversion metric. The diversion value is an estimate, not a verified emissions calculation.

### COLLECTOR

- Maintain a collector profile, service area, location, accepted materials, and availability.
- View eligible pickup requests and accept available work.
- Progress an assigned pickup through collection statuses and record actual collected weight and verified material at completion.
- View active work, pickup history, recorded earnings, and dashboard summaries.
- Collector access to pickup requests is subject to administrator approval and collector availability.

### RECYCLING_CENTER

- Maintain a recycling center profile and accepted material categories.
- View eligible completed deliveries and record received material.
- Track intake records, recycled quantities, and remaining inventory.
- Process inventory records by entering the quantity recycled.
- Review center activity and notifications on the dashboard.

### ADMIN

- Review platform activity, pickup status counts, partner verification queues, and recycling activity.
- Approve or reject collector and recycling center profiles, and manage their account status.
- Inspect recycling center activity and recorded inventory.
- View ranked collector candidates and a recommendation for a pickup, including available location information and straight-line distances.
- Matching is advisory: the recommendation screen does not assign a collector.

### Shared platform capabilities

- JWT-backed authentication and role-protected frontend routes and API endpoints.
- In-app notifications with read and mark-all-as-read actions.
- Responsive React interface with role-specific dashboards and status, loading, error, and empty states.

## Pickup workflow

```text
Customer creates request
        |
        v
Pickup starts as PENDING
        |
        v
Eligible collector accepts
        |
        v
ACCEPTED -> ON_THE_WAY -> ARRIVED -> COLLECTING -> COMPLETED
        |
        v
Recycling center receives completed delivery
        |
        v
Center records recycled quantity and remaining stock
```

Customers can cancel requests when allowed by the backend workflow. Administrators can use geographic candidate ranking as a decision aid; it is not an automatic dispatch step.

## Tech stack

| Area | Technologies |
|---|---|
| Frontend | React, Vite, React Router, Tailwind CSS, Axios |
| Maps | Leaflet and React Leaflet; OpenStreetMap tiles |
| Backend | Node.js, Express |
| Database | MongoDB Atlas, Mongoose |
| Authentication | JSON Web Tokens, bcryptjs |
| Backend middleware | Helmet, CORS, express-rate-limit |
| Deployment | Vercel (frontend), Render (API), MongoDB Atlas (database) |

## Architecture

The client is a React single-page application. It sends requests to the Express API under `/api`; protected endpoints authenticate the user and enforce role authorization before accessing application data through Mongoose.

```mermaid
flowchart LR
    Browser["React + Vite client"] -->|"Axios requests to /api"| API["Express API"]
    API --> Auth["JWT authentication and role authorization"]
    API --> Models["Mongoose models"]
    Models --> DB[("MongoDB Atlas")]
    Browser --> Maps["Leaflet map and OpenStreetMap tiles"]
```

The API is organized into route groups:

| Route prefix | Purpose |
|---|---|
| `/api/auth` | Registration, login, logout, and current-user session |
| `/api/customer` | Customer dashboard, profile, addresses, categories, and pickups |
| `/api/collector` | Collector dashboard, profile, availability, requests, collection status, and earnings |
| `/api/recycling-center` | Center dashboard, profile, deliveries, and inventory processing |
| `/api/admin` | Partner verification and account status, operational pickup and center data |
| `/api/matching` | Admin-only candidate ranking and recommendation |
| `/api/notifications` | List notifications and mark them as read |

The frontend's role routes are guarded separately from the backend's role-protected API routers.

## Repository structure

```text
.
├── client/
│   ├── src/
│   │   ├── components/       # Shared navigation, notifications, and UI components
│   │   ├── context/          # Authentication context
│   │   ├── pages/            # Public pages and role-specific screens
│   │   ├── services/         # API client
│   │   └── utils/            # Role routing and navigation
│   ├── .env.example
│   └── package.json
├── server/
│   ├── src/
│   │   ├── config/           # Environment and database configuration
│   │   ├── controllers/      # API request handlers
│   │   ├── middleware/       # Authentication, authorization, and error handling
│   │   ├── models/           # Mongoose schemas
│   │   ├── routes/           # API route groups
│   │   ├── scripts/          # Administrative setup utilities
│   │   └── seeds/            # Waste-category seed script
│   ├── __tests__/
│   └── package.json
├── docs/
│   └── deployment.md
├── .env.example
└── render.yaml
```

## Local setup

### Prerequisites

- Node.js 22.x and npm.
- MongoDB running locally or a development MongoDB Atlas database.
- Git.

### 1. Clone the repository and prepare environment files

```bash
git clone https://github.com/Akasapu-Pallavi/ReUseGo.git
cd ReUseGo
cp .env.example .env
cp client/.env.example client/.env
```

In PowerShell, copy the example files with:

```powershell
Copy-Item .env.example .env
Copy-Item client\.env.example client\.env
```

Update the local files for your development setup:

| File | Variables |
|---|---|
| Repository-root `.env` | `NODE_ENV`, `PORT`, `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN` |
| `client/.env` | `VITE_API_URL` |

The backend loads the repository-root `.env`. Use a development database and a strong local JWT secret. `VITE_API_URL` is public client configuration; do not put credentials, tokens, or database URIs in any `VITE_*` variable. Environment files are ignored by Git.

### 2. Install dependencies

Run each service in its own terminal:

```bash
cd server
npm ci
```

```bash
cd client
npm ci
```

### 3. Start the application

Start the API from the `server` directory:

```bash
npm run dev
```

Start the Vite client from the `client` directory:

```bash
npm run dev
```

## Live Demo

Visit the deployed ReUseGo application:
https://re-use-go.vercel.app

## Running Locally

After starting the frontend development server,
open the local URL displayed in your terminal
(usually http://localhost:5174).

The local backend API defaults to http://localhost:5000.

### Optional local data setup

- From `server`, `npm run seed` creates or updates the eight waste categories in the configured database. Use a development database, not production.
- The interactive `npm run admin:setup -- --email your-admin@example.com` utility can create the first Admin when no Admin exists. It is disabled when `NODE_ENV=production`; use it only with a development database.

### Tests and checks

Run commands in the relevant package directory:

| Directory | Command | Purpose |
|---|---|---|
| `server` | `npm test` | Run backend Node.js tests |
| `client` | `npm test` | Run frontend role-route tests |
| `client` | `npm run lint` | Lint frontend source |
| `client` | `npm run build` | Create the production frontend build |

## Deployment

The live frontend is deployed on Vercel, the API on Render, and application data is stored in MongoDB Atlas.

### Frontend: Vercel

- Set the project root to `client` and select the Vite framework.
- Install with `npm ci`; build with `npm run build`; publish `dist`.
- Set `VITE_API_URL` to the Render API origin with the `/api` suffix.
- The Vercel rewrite serves the SPA entry point for client-side routes.

### Backend: Render

- Create the service from the repository's `render.yaml`.
- The Blueprint uses `server` as its root directory, `npm ci` to install, and `npm start` to run the API.
- Configure `NODE_ENV`, `MONGODB_URI`, `JWT_SECRET`, and the exact Vercel origin in Render's environment settings. Render supplies `PORT`.
- The health endpoint is `/api/health`; `/api/ready` also checks the MongoDB connection.

Keep the Atlas URI and JWT secret in Render's environment configuration. Never commit real environment files. For deployment steps, CORS configuration, and readiness checks, see [docs\deployment.md](docs\deployment.md).

## Screenshots

Screenshot placeholders are listed below. Add real captures under `docs/screenshots/` and replace each placeholder when available.

| Screen | Placeholder |
|---|---|
| Landing page | `docs\screenshots\landing-page.png` |
| Customer dashboard and pickup request | `docs\screenshots\customer-dashboard.png` |
| Collector dashboard and active pickup | `docs\screenshots\collector-dashboard.png` |
| Recycling center dashboard and inventory | `docs\screenshots\recycling-center-dashboard.png` |
| Admin dashboard and matching tools | `docs\screenshots\admin-dashboard.png` |

## Future improvements

- Add optional real-time delivery for notifications.
- Extend candidate recommendations with road-route distance and estimated travel time.
- Explore optional automated dispatch while keeping collector eligibility and operational controls explicit.
- Add broader impact reporting with clearly documented calculation assumptions.
- Expand automated end-to-end coverage across the four role workflows.

## Author

**Akasapu Pallavi**

- GitHub: [@Akasapu-Pallavi](https://github.com/Akasapu-Pallavi)
- Project: [ReUseGo](https://github.com/Akasapu-Pallavi/ReUseGo)
