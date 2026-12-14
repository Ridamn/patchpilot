<div align="center">

# PatchPilot

**AST-Aware Autonomous Codebase Debugger & Sandbox-Verified PR Reviewer**

[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=for-the-badge&logo=python&logoColor=white)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.100%2B-009688?style=for-the-badge&logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![LangGraph](https://img.shields.io/badge/LangGraph-Agent_Workflow-1C3C3C?style=for-the-badge)](https://langchain-ai.github.io/langgraph/)
[![Tree-sitter](https://img.shields.io/badge/Tree--sitter-AST_Parser-4EAA25?style=for-the-badge)](https://tree-sitter.github.io/)
[![Docker](https://img.shields.io/badge/Docker-Isolated_Sandbox-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://www.docker.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)

</div>

<div>
    

https://github.com/user-attachments/assets/5210b641-eb9e-4557-9c9f-d22687eaf953


</div>
---

## Overview

**PatchPilot** is an automated GitHub Pull Request reviewer and bug-fixing agent that combines **static AST dependency slicing**, **LangGraph multi-step reasoning**, and **hardened Docker sandbox verification** to catch concrete bugs and propose verified fixes—never unverified guesses.

Instead of feeding an entire repository into an LLM or posting speculative comments, PatchPilot:

1. **Ingests GitHub PR Webhooks** (`opened` / `synchronize`) with HMAC SHA-256 signature verification and commit-level idempotency.
2. **Builds a Repository-Wide AST Dependency Graph** using `tree-sitter-python` and `NetworkX`, resolving `CONTAINS` and confidence-scored `CALLS` edges.
3. **Slices Minimal Dependency Context** around the PR diff—extracting modified symbols alongside their 1-hop upstream callers, 1-hop downstream callees, and impacted `test_*` functions.
4. **Investigates & Synthesizes Fixes in LangGraph** using Gemini structured outputs, validating unified diff syntax and retrying up to 3 times with sandbox failure logs.
5. **Verifies Patches in an Isolated Docker Sandbox** (`network_mode="none"`, non-root `UID 1000`, `512m` memory cap, `cap_drop=["ALL"]`) running `pytest`.
6. **Posts Evidence-Backed GitHub PR Reviews** containing inline `suggestion` blocks *only* when the candidate patch passes `pytest` (`VERIFIED`), while streaming live pipeline events to a **React + SSE dashboard**.

---

## Architecture

```mermaid
flowchart LR
    GH["GitHub PR Webhook"] -->|"POST /webhook/github (HMAC-SHA256)"| API["FastAPI Server"]
    API -->|"Persist Job"| PG[("PostgreSQL 16")]
    API -->|"RPUSH job_id"| RQ[("Redis Queue")]

    RQ -->|"BLPOP"| WK["Review Worker"]
    WK -->|"1. Clone & Pin SHAs"| GIT["Git Service"]
    WK -->|"2. Parse & Slice"| AST["Tree-sitter + NetworkX AST Engine"]
    AST -->|"3. Context Slice"| LG["LangGraph Agent"]

    subgraph Agent["LangGraph Verification Loop (max 3 retries)"]
        INV["investigate_bugs"] -->|"bug_found"| PAT["generate_patch"]
        PAT --> SYN["validate_patch_syntax"]
        SYN -->|"valid diff"| SBX["verify_in_sandbox"]
        SYN -->|"invalid diff"| PAT
        SBX -->|"failed + retries left"| PAT
    end

    LG --> Agent
    SBX -->|"git apply + pytest"| DKR["Hardened Docker Sandbox"]
    LG -->|"VERIFIED"| GHAPI["GitHub PR Review API (Inline Suggestions)"]

    WK -->|"Publish Events"| PUB["Redis Pub/Sub"]
    PUB -->|"GET /jobs/{id}/stream (SSE)"| API
    API -->|"Live Stream + Diffs"| UI["React + Tailwind Dashboard"]
```

---

## Key Features

- **AST-Guided Context Slicing**
  - Uses `tree-sitter-python` to index classes, functions, methods, imports, and intra-function calls into a `NetworkX` directed graph.
  - Resolves `self.method()`, same-file calls, explicit module imports, and attribute calls with confidence scoring (`1.0`, `0.85`, `0.6`, `0.4`).
  - Intersects unified diff hunk line ranges with AST symbols to feed the LLM only modified symbols, 1-hop callers/callees, and related tests.
- **Self-Healing LangGraph Agent Loop**
  - `investigate_bugs`: Audits diffs for concrete logic errors, boundary/off-by-one bugs, `None` dereferences, broken caller contracts, and security flaws.
  - `generate_patch`: Produces `git apply`-compatible unified diffs while preserving caller-facing signatures.
  - `validate_patch_syntax`: Verifies unified diff headers (`--- a/`, `+++ b/`, `@@ `) before spinning up a container.
  - `verify_in_sandbox`: Executes `pytest` on a trial copy and feeds trimmed failure logs (`<= 3000` chars) back into patch regeneration on retry.
- **Hardened Docker Execution Sandbox**
  - Runs `pytest -v --tb=short` inside `patchpilot-sandbox:latest` (`python:3.11-slim`) with `network_mode="none"`, unprivileged user `1000:1000`, `512m` memory limit, `1.0` CPU core, `pids_limit=64`, `cap_drop=["ALL"]`, and `no-new-privileges`.
  - Distinguishes passing suites (`VERIFIED`), failing tests (`REJECTED` after max retries), and empty test suites (`exit_code == 5` → `INCONCLUSIVE`).
- **Safe GitHub Integration**
  - Converts verified unified diffs into file/line `suggestion` comment blocks via the GitHub Pull Request Review API.
  - Always submits reviews with `event: "COMMENT"`—never auto-approves or auto-merges without human sign-off.
- **Real-Time Observability Dashboard**
  - Built with React 19, TypeScript, Vite, and Tailwind CSS v4.
  - Combines PostgreSQL snapshot recovery with Redis Pub/Sub **Server-Sent Events (SSE)** (`useJobStream`) so page refreshes never lose pipeline state.
  - Displays the AST dependency slice (callers, modified symbols, callees, impacted tests), structured bug findings, side-by-side PR diff vs. verified patch diff, and sandbox test logs.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Backend API & Worker** | Python 3.11+, FastAPI, Uvicorn, Pydantic Settings, SQLAlchemy 2.0, HTTPX |
| **AI & Static Analysis** | LangGraph, `langchain-google-genai` (Gemini), Tree-sitter, `tree-sitter-python`, NetworkX |
| **Data & Messaging** | PostgreSQL 16 (`psycopg`), Redis 7 (Work Queue + Pub/Sub SSE) |
| **Sandbox & Infra** | Docker SDK for Python, Docker Compose, hardened `python:3.11-slim` + `pytest` image |
| **Frontend Dashboard** | React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons |

---

## Project Structure

```text
patchpilot/
├── backend/
│   ├── app/
│   │   ├── agent/              # LangGraph state, Pydantic schemas, nodes, and graph wiring
│   │   ├── api/                # FastAPI routers (/webhook/github, /jobs, /jobs/{id}/stream)
│   │   ├── ast_engine/         # Tree-sitter parser, NetworkX dependency graph, context slicer
│   │   ├── core/               # PostgreSQL engine/session & Redis queue/PubSub client
│   │   ├── github/             # Unified diff -> GitHub inline suggestion poster
│   │   ├── models/             # SQLAlchemy ReviewJob model & JobStatus enum
│   │   ├── sandbox/            # Hardened Docker runner for git apply + pytest verification
│   │   ├── services/           # Safe git clone, SHA pinning, and unified diff extraction
│   │   ├── workers/            # Redis BLPOP background worker orchestrating the full pipeline
│   │   ├── config.py           # Environment configuration via pydantic-settings
│   │   └── main.py             # FastAPI entrypoint, CORS, and /health endpoint
│   ├── tests/
│   │   └── benchmark.py        # Multi-case evaluation benchmark (context reduction & fix rate)
│   └── requirements.txt
├── docker/
│   └── sandbox.Dockerfile      # Minimal non-root pytest sandbox image
├── frontend/
│   ├── src/
│   │   ├── components/         # DependencyGraphView, DiffViewer
│   │   ├── hooks/              # useJobStream (SSE client)
│   │   ├── types/              # TypeScript interfaces for jobs, findings, and graph stats
│   │   └── App.tsx             # Split-view PR review & live verification dashboard
│   └── package.json
├── docker-compose.yml          # PostgreSQL 16 & Redis 7 services
└── .env.example                # Environment variable template
```

---

## Getting Started

### Prerequisites

- **Python** 3.11+
- **Node.js** 20+ & **npm**
- **Docker** & **Docker Compose** (daemon running for Postgres, Redis, and the verification sandbox)
- **Git**
- A **Google Gemini API key** (and optionally a **GitHub Personal Access Token** to post live PR reviews)

### 1. Clone & Configure Environment

```bash
git clone https://github.com/Ridamn/patchpilot.git
cd patchpilot
cp .env.example .env
```

Update `.env` with your credentials:

```env
APP_ENV=development
GITHUB_WEBHOOK_SECRET=your_webhook_secret
WORKSPACE_BASE_DIR=./tmp/workspaces
GITHUB_TOKEN=                          # Optional: required to clone private repos & post PR reviews

DATABASE_URL=postgresql+psycopg://patchpilot:patchpilot_dev_password@localhost:5433/patchpilot_db
REDIS_URL=redis://localhost:6379/0

GEMINI_API_KEY=your_gemini_api_key_here
LLM_MODEL=gemini-3.5-flash-lite
```

### 2. Start PostgreSQL & Redis

```bash
docker compose up -d
```

This starts `patchpilot_postgres` (exposed on port `5433`) and `patchpilot_redis` (exposed on port `6379`) with health checks enabled.

### 3. Build the Isolated Sandbox Image

```bash
docker build -t patchpilot-sandbox:latest -f docker/sandbox.Dockerfile .
```

### 4. Start the Backend API & Review Worker

Open two terminals inside `backend/` (with a Python virtual environment activated):

```bash
cd backend
python -m venv venv
# Windows: .\venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
```

**Terminal 1 — FastAPI Server:**

```bash
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

**Terminal 2 — Background Review Worker:**

```bash
python -m app.workers.review_worker
```

### 5. Start the Frontend Dashboard

```bash
cd frontend
npm install
npm run dev
```

Open [http://localhost:5173](http://localhost:5173) to inspect queued PR reviews, live SSE progress streams, AST dependency slices, and sandbox verification logs.

---

## API Reference

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Service health check (`status`, `service`, `version`). |
| `POST` | `/webhook/github` | Receives GitHub `pull_request` (`opened`, `synchronize`) events, validates `X-Hub-Signature-256`, deduplicates by `(repo, pr_number, head_sha)`, and enqueues the job. |
| `GET` | `/jobs` | Lists recent `ReviewJob` summaries ordered by creation time (`?limit=20`). |
| `GET` | `/jobs/{job_id}` | Returns full job details including `findings_json`, `graph_stats_json`, `diff_text`, `proposed_patch`, and `test_logs`. |
| `GET` | `/jobs/{job_id}/stream` | Streams live status updates via SSE (emits initial PostgreSQL state snapshot followed by Redis Pub/Sub events). |

---

## Evaluation Benchmark

PatchPilot includes an end-to-end benchmark harness at `backend/tests/benchmark.py` that creates temporary Git repositories with realistic PR diffs and evaluates the full **AST Slicing + LangGraph + Docker Sandbox** pipeline across three defect classes:

1. `ZeroDivisionError` in `billing_service.py` (`average_discount`)
2. Off-by-one boundary error in `inventory_service.py` (`can_reserve_stock`)
3. `NoneType AttributeError` in `auth_service.py` (`extract_bearer_token`)

Run the benchmark (requires `GEMINI_API_KEY` in `.env` and the `patchpilot-sandbox:latest` Docker image):

```bash
cd backend
python -m tests.benchmark
```

It reports **Bug Localization Accuracy**, **Sandbox Verified Fix Rate**, **Average Context Size Reduction (%)** compared to full-repo prompts, and **Average End-to-End Review Time**.

---

## Security & Trust Boundaries

- **Webhook Authentication:** Rejects unsigned or invalid requests via constant-time HMAC SHA-256 comparison (`hmac.compare_digest`).
- **Git & Path Hardening:** Validates `owner/repo` and commit SHAs against strict regex allowlists, runs `git` with `shell=False`, redacts tokens in error logs, and enforces workspace path containment.
- **Prompt Injection Defense:** Wraps untrusted PR diffs and AST snippets inside `<untrusted_pr_diff>` and `<untrusted_ast_context>` boundaries with explicit instructions to treat code/comments strictly as passive data.
- **Sandboxed Test Execution:** Candidate patches run inside an ephemeral, non-root, network-disabled Docker container with dropped Linux capabilities and strict CPU/memory/PID limits, and temporary workspaces are cleaned up after every job.
