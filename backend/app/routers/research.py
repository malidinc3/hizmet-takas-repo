from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Path, Query, Request
from pydantic import Field, StringConstraints

from app.routers.communication import Input, RecordId, service
from app.routers.profiles import CurrentProfileId
from app.schemas.input import ValidateText

router = APIRouter(prefix="/research", tags=["Research"])
Code = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=80), ValidateText]
IdPath = Annotated[int, Path(gt=0, lt=2**63)]


class ParticipantCreate(Input):
    study_id: RecordId
    participant_code: Code
    consent_version: Code
    consent_confirmed: Literal[True]


class SessionCreate(Input):
    participant_id: RecordId
    prototype_version: Code


class AttemptCreate(Input):
    task_id: RecordId
    outcome: Literal["success", "failure", "abandoned"]
    elapsed_seconds: Annotated[int, Field(strict=True, ge=0, le=86400)]
    failure_reason_code: Code | None = None


class TrialCreate(Input):
    study_id: RecordId
    scenario_code: Code
    model_version: Code | None = None
    outcome: Code
    reason_code: Code | None = None
    score: Annotated[float, Field(ge=0, le=100)] | None = None


class SurveyCreate(Input):
    instrument_id: RecordId
    answers: Annotated[dict[int, Annotated[int, Field(strict=True, ge=-32768, le=32767)]], Field(min_length=1, max_length=200)]


def require_researcher(connection, actor):
    if not connection.execute(
        """SELECT 1 FROM public.user_roles ur JOIN public.roles r ON r.id = ur.role_id
           WHERE ur.user_id = %s AND r.code = 'researcher'""", (actor,),
    ).fetchone():
        raise HTTPException(403, "Researcher role required")


def active_session(connection, session_id):
    session = connection.execute(
        """SELECT s.study_id, s.started_at FROM research.test_sessions s JOIN research.participants p ON p.id = s.participant_id
           WHERE s.id = %s AND s.ended_at IS NULL AND p.withdrawn_at IS NULL FOR UPDATE OF s, p""", (session_id,),
    ).fetchone()
    if session is None:
        raise HTTPException(409, "Session is unavailable or closed")
    return session


@router.get("/studies")
def studies(actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        return connection.execute("SELECT id, code, title FROM research.studies ORDER BY id").fetchall()


@router.get("/studies/{id}/tasks")
def tasks(id: IdPath, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        return connection.execute(
            "SELECT id, code, title, success_criteria FROM research.tasks WHERE study_id = %s ORDER BY id", (id,),
        ).fetchall()


@router.post("/participants", status_code=201)
def create_participant(data: ParticipantCreate, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        row = connection.execute(
            """INSERT INTO research.participants (study_id, participant_code, consent_version) VALUES (%s, %s, %s)
               ON CONFLICT (study_id, participant_code) DO NOTHING RETURNING id, study_id, participant_code, consented_at""",
            (data.study_id, data.participant_code, data.consent_version),
        ).fetchone()
        if row is None:
            raise HTTPException(409, "Participant code already exists")
        return row


@router.post("/participants/{id}/withdraw")
def withdraw(id: IdPath, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        row = connection.execute(
            """UPDATE research.participants SET withdrawn_at = COALESCE(withdrawn_at, now())
               WHERE id = %s RETURNING id, withdrawn_at""", (id,),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Participant not found")
        return row


@router.post("/sessions", status_code=201)
def create_session(data: SessionCreate, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        row = connection.execute(
            """INSERT INTO research.test_sessions (participant_id, study_id, prototype_version)
               SELECT id, study_id, %s FROM research.participants WHERE id = %s AND withdrawn_at IS NULL FOR SHARE
               RETURNING id, study_id, started_at""", (data.prototype_version, data.participant_id),
        ).fetchone()
        if row is None:
            raise HTTPException(409, "Participant is unavailable or withdrew consent")
        return row


@router.post("/sessions/{id}/finish")
def finish_session(id: IdPath, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        row = connection.execute(
            "UPDATE research.test_sessions SET ended_at = COALESCE(ended_at, now()) WHERE id = %s RETURNING id, ended_at", (id,),
        ).fetchone()
        if row is None:
            raise HTTPException(404, "Session not found")
        return row


@router.post("/sessions/{id}/attempts", status_code=201)
def record_attempt(id: IdPath, data: AttemptCreate, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        session = active_session(connection, id)
        return connection.execute(
            """INSERT INTO research.task_attempts (session_id, task_id, study_id, started_at, ended_at, outcome, failure_reason_code)
               VALUES (%s, %s, %s, greatest(%s, now() - make_interval(secs => %s)), now(), %s, %s)
               RETURNING id, task_id, started_at, ended_at, outcome, failure_reason_code""",
            (id, data.task_id, session["study_id"], session["started_at"], data.elapsed_seconds, data.outcome, data.failure_reason_code),
        ).fetchone()


@router.post("/match-trials", status_code=201)
def record_trial(data: TrialCreate, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        return connection.execute(
            """INSERT INTO research.match_trials (study_id, scenario_code, model_version, outcome, reason_code, score)
               VALUES (%s, %s, %s, %s, %s, %s) RETURNING id, evaluated_at""",
            (data.study_id, data.scenario_code, data.model_version, data.outcome, data.reason_code, data.score),
        ).fetchone()


@router.get("/survey-instruments/{id}/items")
def survey_items(id: IdPath, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        return connection.execute(
            "SELECT id, item_no, prompt, min_value, max_value FROM research.survey_items WHERE instrument_id = %s ORDER BY item_no", (id,),
        ).fetchall()


@router.get("/survey-instruments")
def instruments(actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        return connection.execute("SELECT id, title, version FROM research.survey_instruments ORDER BY id").fetchall()


@router.post("/sessions/{id}/surveys", status_code=201)
def submit_survey(id: IdPath, data: SurveyCreate, actor: CurrentProfileId, request: Request):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        active_session(connection, id)
        rows = connection.execute(
            "SELECT id, min_value, max_value FROM research.survey_items WHERE instrument_id = %s FOR SHARE", (data.instrument_id,),
        ).fetchall()
        if set(data.answers) != {row["id"] for row in rows} or any(
            not row["min_value"] <= data.answers[row["id"]] <= row["max_value"] for row in rows
        ):
            raise HTTPException(422, "Provide an in-range answer for each survey item")
        if connection.execute(
            "SELECT 1 FROM research.survey_submissions WHERE session_id = %s AND instrument_id = %s", (id, data.instrument_id)
        ).fetchone():
            raise HTTPException(409, "Survey already submitted for this session")
        submission = connection.execute(
            "INSERT INTO research.survey_submissions (session_id, instrument_id) VALUES (%s, %s) RETURNING id, submitted_at",
            (id, data.instrument_id),
        ).fetchone()
        with connection.cursor() as cursor:
            cursor.executemany(
                """INSERT INTO research.survey_answers (submission_id, item_id, instrument_id, min_value, max_value, answer_value)
                   VALUES (%s, %s, %s, %s, %s, %s)""",
                [(submission["id"], row["id"], data.instrument_id, row["min_value"], row["max_value"], data.answers[row["id"]]) for row in rows],
            )
        return submission


@router.get("/studies/{id}/results")
def results(id: IdPath, actor: CurrentProfileId, request: Request, limit: Annotated[int, Query(ge=1, le=100)] = 50,
            offset: Annotated[int, Query(ge=0, le=10_000)] = 0):
    with service(request).connection() as connection:
        require_researcher(connection, actor)
        params = (id, limit, offset)
        return {
            "attempts": connection.execute(
                """SELECT a.* FROM research.task_attempts a JOIN research.test_sessions s ON s.id = a.session_id
                   JOIN research.participants p ON p.id = s.participant_id
                   WHERE a.study_id = %s AND p.withdrawn_at IS NULL ORDER BY a.id LIMIT %s OFFSET %s""", params,
            ).fetchall(),
            "match_trials": connection.execute(
                "SELECT * FROM research.match_trials WHERE study_id = %s ORDER BY id LIMIT %s OFFSET %s", params,
            ).fetchall(),
            "survey_answers": connection.execute(
                """SELECT a.submission_id, a.item_id, a.answer_value FROM research.survey_answers a
                   JOIN research.survey_submissions r ON r.id = a.submission_id
                   JOIN research.test_sessions s ON s.id = r.session_id JOIN research.participants p ON p.id = s.participant_id
                   WHERE s.study_id = %s AND p.withdrawn_at IS NULL ORDER BY a.submission_id, a.item_id LIMIT %s OFFSET %s""", params,
            ).fetchall(),
        }
