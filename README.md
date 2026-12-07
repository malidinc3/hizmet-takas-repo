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

PostgreSQL integration, authentication and business APIs are not implemented yet. Copy backend/.env.example to backend/.env when implementing database configuration; never commit real secrets.

## Workflow
main = stable; develop = integration. Create feature branches from develop and open PRs back to develop. Review shared schema changes together. Merge tested releases into main.
See [API draft](docs/api-design.md) and [database decisions](docs/database-design.md).
