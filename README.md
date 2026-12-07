# Hizmet Takas — MIS 411

AI-assisted peer-to-peer service exchange platform.

## MVP
Users list offered and wanted services, search manually, receive reciprocal matching suggestions, propose a bilateral exchange, confirm completion and review each other. No money, coins or multi-party exchange.

## Team
- Ali: backend — profiles, services, search.
- Halil: backend — PostgreSQL, exchange and reviews (proposed).
- Nesibe: frontend and API integration.
- Matching, contract decisions and integration tests: shared.

## Structure
- backend/ — FastAPI application
- frontend/ — frontend workspace (framework TBD)
- docs/ — API contract and design notes

## Local backend (Python 3.11+ suggested)
From the repository root:
```sh
cd backend
python -m venv .venv
# Windows PowerShell: .venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload
```
Health: http://127.0.0.1:8000/health
Swagger: http://127.0.0.1:8000/docs
Run tests from backend/: `python -m pytest`.

The Profile API currently uses in-memory data. PostgreSQL integration and production authentication are pending. Copy backend/.env.example to backend/.env when implementing database configuration; never commit real secrets.

### Local profile demo

Run from `backend/` in PowerShell with the virtual environment active:

```powershell
$env:PROFILE_DEMO_MODE = "local"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --no-proxy-headers
```

Open Swagger and try `GET /users/me` or `PATCH /users/me`. Both use the fixed demo profile created at startup. Creating another profile with `POST /users` does not change the demo identity. Use `GET /users/{id}` with the ID returned by the create request to view that profile.

Use this mode on loopback without a reverse proxy. To disable it, stop the server, remove the variable with `Remove-Item Env:PROFILE_DEMO_MODE`, and restart. The two `/users/me` endpoints then return 401. Restarting the server resets all mock profile data.

## Workflow
main = stable; develop = integration. Create feature branches from develop and open PRs back to develop. Review shared schema changes together. Merge tested releases into main.
See [API draft](docs/api-design.md) and [database decisions](docs/database-design.md).
