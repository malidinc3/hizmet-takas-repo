# Database design — discussion draft

Halil owns the PostgreSQL design. Proposed entities (not migrations): users, skills, user_services, exchanges, reviews.
Agree ID type, service categories, offered/wanted representation, foreign keys, deletion policy, timestamps, demo seed and migration tooling.
Exchange references two distinct users and two offered services, one belonging to each party. Preserve exchange history if a service is removed.
Proposed states: pending, accepted, rejected, cancelled, completed. Completion requires both parties' confirmation (TBD). Reviews unique per exchange/reviewer, rating 1–5; only completed exchanges.
Agree transactions/concurrency, authorization and indexes with API developers before coding.
