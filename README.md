# Hizmet Takas — MIS 411

AI-assisted peer-to-peer service exchange platform.

## MVP
Users list offered and wanted services, search manually, receive reciprocal matching suggestions, propose a bilateral exchange, confirm completion and review each other. No money, coins or multi-party exchange.

## Team
- Ali: backend — profiles, services, search.
- Halil: backend — PostgreSQL, exchange and reviews (proposed).
- Nesibe: frontend and API integration.
- Matching, contract decisions and integration tests: shared.

## Ekip entegrasyon notları

ChatGPT veya Codex ile çalışırken depoyu açın ve ilgili rolün başlangıç metnini kullanın. Asistan, mevcut dalı, ilgili dosyaları ve API taslağını kontrol ederek işe başlamalı.

- **Halil** — [PostgreSQL ve takas bağlamı](#halil--postgresql-ve-takas)
- **Nesibe** — [Frontend ve API entegrasyonu bağlamı](frontend/README.md#nesibe--frontend-ve-api-entegrasyonu)

### Halil — PostgreSQL ve takas

Profile ve Services API’leri bellek içi depolar kullanıyor. Profil ve ilan ID’leri, katalog kayıtları ve API alanları mock sözleşmesinin parçası. PostgreSQL taslağı ekip kararı bekliyor. İlanların takas geçmişiyle ilişkisi ve kalıcı silme davranışı tasarım görüşmesinde netleştirilecek. [Veritabanı taslağı](docs/database-design.md) · [API sözleşmesi](docs/api-design.md)

Manuel arama da ilan deposunu kullanıyor. PostgreSQL’e geçişte beceri adı ve ilan açıklaması eşleşmesi ile tür filtresi için mevcut API davranışını referans al. [Arama sözleşmesi](docs/api-design.md#manual-search-mock-contract)

> MIS 411 projesinde Halil olarak PostgreSQL ve takas geliştirmesi üzerinde çalışıyorum. Önce `git status -sb`, `docs/database-design.md`, `docs/api-design.md` ve varsa mevcut profil ve ilan depolama kodunu incele. Profile API `feature/profile` dalında başladı. Services API, Profile API üzerine kurulan `feature/services` dalında geliştiriliyor. Bu dalların elimdeki depoda erişilebilirliğini ve mevcut dalda hangi API’lerin bulunduğunu kontrol et. Mock uygulamadaki tamsayı ID’leri, katalog verilerini ve silme davranışını geçici kabul et. Ali’yle birlikte kararlaştıracağımız veritabanı şeması için ID tipi, profil–beceri–ilan ilişkileri ve takas geçmişinin korunmasıyla ilgili açık kararları özetle. Onaylanmış tasarıma göre görevimde ilerle ve API sözleşmesini etkileyen noktaları belirt.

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

The Profile, Services and Search APIs use in-memory data. PostgreSQL integration and production authentication are pending. Copy backend/.env.example to backend/.env when implementing database configuration; never commit real secrets.

### Local profile demo

Run from `backend/` in PowerShell with the virtual environment active:

```powershell
$env:PROFILE_DEMO_MODE = "local"
python -m uvicorn app.main:app --reload --host 127.0.0.1 --no-proxy-headers
```

Open Swagger and try `GET /users/me` or `PATCH /users/me`. Both use the fixed demo profile created at startup. Creating another profile with `POST /users` does not change the demo identity. Use `GET /users/{id}` with the ID returned by the create request to view that profile.

For a service listing, get a skill ID from `GET /skills`, then send it with `type` and `description` to `POST /services`. The listing belongs to the demo profile and appears in `GET /users/{id}/services`. Use the listing's ID with `PATCH /services/{id}` or `DELETE /services/{id}`.

Try `GET /search` in Swagger with a keyword from a skill name or listing description and an optional `offered` or `wanted` filter. The search uses the listings created in the running server.

Use this mode on loopback without a reverse proxy. To disable it, stop the server, remove the variable with `Remove-Item Env:PROFILE_DEMO_MODE`, and restart. The `/users/me` endpoints and service writes then return 401. Restarting the server resets all mock profiles and service listings.

## Workflow
main = stable; develop = integration. Create feature branches from develop and open PRs back to develop. Review shared schema changes together. Merge tested releases into main.
See [API draft](docs/api-design.md) and [database decisions](docs/database-design.md).
