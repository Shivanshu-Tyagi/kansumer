# KANSUMER marketplace

A multi-vendor e-commerce marketplace: customers buy from many sellers in one order, each seller ships and is paid out separately, and an admin portal runs approvals, support, returns and settlements. The repository is named `dupertech`, the earlier product name. Every UI and email says KANSUMER.

> **Status:** in development, not yet production-ready.

## Repository layout

```text
.
├── backend/              # Express 4 + Mongoose 8 API (port 5000), Jest tests in backend/tests
├── user/                 # Customer storefront, React + Vite (dev port 3002)
├── seller/               # Seller portal, React + Vite (dev port 3001)
├── admin/                # Admin portal, React + Vite (dev port 3000)
├── e2e/                  # Playwright end-to-end tests across the three apps
├── docs/                 # DuperTech-Blueprint.pdf (original product blueprint)
├── .github/              # Pull request template, CODEOWNERS, CI workflow
└── docker-compose.yml    # Local production-like stack: MongoDB replica set, API, three nginx-served apps
```

## Run it locally

You need Node 22 and MongoDB 7 running as a **replica set** (order creation and settlement use transactions).

```bash
# API
cd backend
cp .env.example .env      # fill in values; never commit .env
npm install
npm run seed              # creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD / ADMIN_NAME
npm run dev               # http://localhost:5000

# Each front end, in its own terminal (user / seller / admin)
cd user
cp .env.example .env
npm install
npm run dev
```

The user app reads the API URL from `VITE_API_BASE_URL`; the seller and admin apps read `VITE_API_URL`.

Or run everything in containers: `cp backend/.env.example backend/.env`, then `docker compose up --build`. The apps are then at http://localhost:8082 (user), http://localhost:8081 (seller) and http://localhost:8080 (admin).

## Tests

```bash
cd backend && npm test    # Jest against a test database (see backend/tests/setupEnv.js)
cd e2e && npm test        # Playwright; needs the stack running
```

CI runs the backend tests and builds all three apps on every pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Contributing

Work happens on a branch and goes in through a reviewed pull request; nobody pushes to `production` or `main` directly. Fill in the pull request template.

## More documentation

- [backend/README.md](backend/README.md): API modules, settlement, returns, settings
- Older development notes at the repo root: `CHANGES-SUMMARY.txt`, `ORDER-LIFECYCLE-BUGS-2026-09-15.txt`, `RETURN_MANAGEMENT_PLAN.txt`. They record earlier states of the project and are not kept up to date.
