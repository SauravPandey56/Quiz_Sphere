<div align="center">

# QuizSphere

### Production-Ready Online Assessment & Proctored Examination Platform

A full-stack **MERN** modular monolith built for educational institutions and organizations to author, approve, schedule, proctor, and evaluate online exams with cryptographic answer protection, role-based access control, and real-time analytics.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-quizsphere--saurav.vercel.app-1C1917?logo=vercel&logoColor=white)](https://quizsphere-saurav.vercel.app/login)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F7E479?labelColor=1C1917)](./LICENSE)

**[Live Demo](https://quizsphere-saurav.vercel.app/login)** · [Screenshots](#-visual-showcase) · [Architecture](#-system-architecture) · [DFD](#-data-flow-diagrams-dfd) · [Data Model](#-database-er-diagram--indexes) · [Setup](#-getting-started-step-by-step) · [API Reference](#-api-reference) · [Security](#-security-architecture)

</div>

### Production-Ready Online Assessment & Proctored Examination Platform

A full-stack **MERN** modular monolith built for educational institutions and organizations to author, approve, schedule, proctor, and evaluate online exams with cryptographic answer protection, role-based access control, and real-time analytics.

[![Node.js](https://img.shields.io/badge/Node.js-20%2B-339933?logo=node.js&logoColor=white)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)](https://expressjs.com/)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose%209-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-F7E479?labelColor=1C1917)](./LICENSE)

**[Live Demo](https://quizsphere-saurav.vercel.app/login)** · [Screenshots](#-visual-showcase) · [Architecture](#-system-architecture) · [DFD](#-data-flow-diagrams-dfd) · [Data Model](#-database-er-diagram--indexes) · [Setup](#-getting-started-step-by-step) · [API Reference](#-api-reference) · [Security](#-security-architecture)

</div>

---

## Table of Contents

1. [Overview & Mental Model](#-overview--mental-model)
2. [Core Features by Role](#-core-features-by-role)
3. [Visual Showcase (Screenshots)](#-visual-showcase)
4. [System Architecture](#-system-architecture)
5. [Data Flow Diagrams (DFD)](#-data-flow-diagrams-dfd)
6. [Lifecycle & Sequence Diagrams](#-lifecycle--sequence-diagrams)
7. [Database ER Diagram & Indexes](#-database-er-diagram--indexes)
8. [Technology Stack](#-technology-stack)
9. [Project Structure](#-project-structure)
10. [Getting Started (Step-by-Step)](#-getting-started-step-by-step)
11. [Environment Variables Reference](#-environment-variables-reference)
12. [Security Architecture](#-security-architecture)
13. [API Reference](#-api-reference)
14. [Testing, Load Testing & Maintenance Scripts](#-testing-load-testing--maintenance-scripts)
15. [Production Deployment Checklist](#-production-deployment-checklist)
16. [Troubleshooting (Beginner FAQ)](#-troubleshooting-beginner-faq)
17. [Contributing & License](#-contributing--license)

---

## 🎯 Overview & Mental Model

Conducting online university exams requires more than rendering multiple-choice questions. If a student refreshes the page, answers must survive. If a device clock is wrong, the timer must still be fair. If an examiner wants to edit a live quiz, an administrator must approve it. If the database is inspected, correct answers must not be readable in plain text.

**QuizSphere** solves these problems using a clean **Modular Monolith** architecture:

```text
Quiz (Content & Marking Blueprint)
  └── Questions (AES-256-GCM Encrypted Correct Answers, ordered)
        └── ExamDeployment (Schedule Window, Duration, Targeting, Live Controls)
              └── ExamSession / Attempt (Per-Candidate Timer, clientSeq Autosave, Evaluation)
```

> **Tip for Junior Developers:** The single most important distinction in this codebase is **Quiz vs. ExamDeployment**:
> - A **`Quiz`** holds the title, course, examiner, total marks, approval status (`DRAFT` / `REVIEW` / `APPROVED`), and linked `Question` documents.
> - An **`ExamDeployment`** holds *when* and *for whom* that quiz runs (start/end window, duration, campus/branch/semester/section targeting, pause state, broadcast banner).
> - An **`ExamSession`** is one candidate's attempt against a specific deployment.

---

## ✨ Core Features by Role

| Role | Responsibilities & Capabilities |
| :--- | :--- |
| **Candidate** | Eligibility-filtered dashboard · Live & upcoming exam countdowns · Device readiness check (online + fullscreen) · Distraction-free fullscreen proctored exam runner · Violation warnings (tab switch / blur / fullscreen exit, auto-submit on 3rd warning) · Debounced autosave with `clientSeq` conflict protection · Instant score breakdown, answer sheet visualization, analytics, cross-campus leaderboard & notifications |
| **Examiner** | 4-step quiz creation wizard (basics, audience targeting, schedule, marks) · 3-pane **Question Builder** with live candidate preview, drag/reorder, duplicate, and bulk import · Equal or individual mark distribution with negative marking · Review submission workflow & edit-permission request flow for locked quizzes · Examiner-scoped participation and score analytics |
| **Administrator** | Dedicated, server-configured admin portal path (`ADMIN_PORTAL_PATH`) · HttpOnly cookie session with CSRF token & instant server-side revocation · Quiz review, approval, scheduling, and postponing · Live exam controls (**pause/resume**, **extend time**, **broadcast message**, **force-submit**) · User management (create, block/unblock, delete, audited academic detail corrections) · Course & academic option configuration · Split-pane support inbox · Platform-wide analytics & append-only audit logs |

---

## 📸 Visual Showcase

All screenshots below are rendered from the actual production build across **Desktop (`1440×900`)** and **Mobile (`390×844`)** viewports.

### 1. Public Landing & Registration

| Landing & Sign In (Desktop) | Landing (Mobile) |
| :---: | :---: |
| ![Landing & Sign In Desktop](docs/screenshots/landing-desktop.jpg) | ![Landing Mobile](docs/screenshots/landing-mobile.jpg) |

| Multi-Step Account Registration (Desktop) |
| :---: |
| ![Register Desktop](docs/screenshots/register-desktop.jpg) |

### 2. Candidate Workspace

| Today / Overview (Desktop) | Today / Overview (Mobile) |
| :---: | :---: |
| ![Candidate Overview Desktop](docs/screenshots/candidate-overview-desktop.jpg) | ![Candidate Overview Mobile](docs/screenshots/candidate-overview-mobile.jpg) |

| Assigned Quizzes | Candidate Analytics | Leaderboard |
| :---: | :---: | :---: |
| ![Candidate Quizzes](docs/screenshots/candidate-quizzes-desktop.jpg) | ![Candidate Analytics](docs/screenshots/candidate-analytics-desktop.jpg) | ![Candidate Leaderboard](docs/screenshots/candidate-leaderboard-desktop.jpg) |

### 3. Proctored Exam Experience

| Exam Instructions Cover | Attempt Result & Marked Answers |
| :---: | :---: |
| ![Exam Instructions](docs/screenshots/exam-instructions-desktop.jpg) | ![Attempt Result](docs/screenshots/exam-result-desktop.jpg) |

| Active Exam Runner (Desktop) | Active Exam Runner (Mobile) |
| :---: | :---: |
| ![Exam Runner Desktop](docs/screenshots/exam-runner-desktop.jpg) | ![Exam Runner Mobile](docs/screenshots/exam-runner-mobile.jpg) |

### 4. Examiner Workspace & Question Builder

| Examiner Dashboard | 3-Pane Question Builder |
| :---: | :---: |
| ![Examiner Dashboard](docs/screenshots/examiner-dashboard-desktop.jpg) | ![Question Builder](docs/screenshots/question-builder-desktop.jpg) |

### 5. Administrator Workspace

| Admin Dashboard | Quizzes & Live Exam Controls |
| :---: | :---: |
| ![Admin Dashboard](docs/screenshots/admin-dashboard-desktop.jpg) | ![Admin Quizzes](docs/screenshots/admin-quizzes-desktop.jpg) |

| User Management | Platform Analytics |
| :---: | :---: |
| ![Admin Users](docs/screenshots/admin-users-desktop.jpg) | ![Admin Analytics](docs/screenshots/admin-analytics-desktop.jpg) |

| Split-Pane Support Inbox | System Configuration |
| :---: | :---: |
| ![Admin Support Inbox](docs/screenshots/admin-feedback-desktop.jpg) | ![Admin Settings](docs/screenshots/admin-settings-desktop.jpg) |

---

## 🏗 System Architecture

QuizSphere separates concerns cleanly into a **React SPA frontend**, a **layered Express 5 REST API backend** (`Routes → Controller → Service → Model`), and **MongoDB** persistence with local file storage for profile images.

```mermaid
flowchart TB
    subgraph Clients["Client Layer (Browser)"]
        UI["React 19 SPA (Vite 8 + Tailwind CSS 4)"]
        Router["React Router 7 (Role-Based Routing)"]
        Axios["Centralized Axios Client (apiClient.js)"]
        UI --> Router --> Axios
    end

    subgraph SecurityEdge["API Edge & Middleware Pipeline (backend/src/app.js)"]
        Proxy["Reverse Proxy (TRUST_PROXY hop count)"]
        Helmet["Helmet Headers + Strict CSP"]
        CORS["Per-Request CORS Policy"]
        Cookies["Cookie Parser & Body Limits (100kb / 4mb profile)"]
        RateLimit["Rate Limiters & MongoDB Login Throttling"]
        AuthMW["Auth Middleware (Bearer JWT / Admin Cookie + CSRF)"]
        Proxy --> Helmet --> CORS --> Cookies --> RateLimit --> AuthMW
    end

    subgraph Modules["Backend Feature Modules (Routes -> Controller -> Service -> Model)"]
        MAuth["auth & admin"]
        MUsers["users & audit"]
        MQuizzes["quizzes & questions"]
        MSessions["exam-sessions & scoring"]
        MMisc["courses, settings, notifications, feedback"]
    end

    subgraph Shared["Shared Core Utilities"]
        Enc["AES-256-GCM Encryption (encryption.js)"]
        Elig["Eligibility Rules (examEligibility.js)"]
        Err["ServiceError & Error Handler"]
    end

    subgraph Data["Storage Layer"]
        Mongo[("MongoDB (Mongoose 9)")]
        Disk[("Local Disk (/uploads profile images)")]
    end

    Axios -->|"HTTPS JSON / HttpOnly Cookie"| Proxy
    AuthMW --> Modules
    MQuizzes --> Enc
    MSessions --> Enc
    MSessions --> Elig
    Modules --> Err
    Modules --> Mongo
    MUsers --> Disk
```

### How a Request Flows (For Beginners)

1. **Frontend Component** triggers a service helper (e.g., `frontend/src/features/exam/services/examService.js`).
2. **`apiClient.js`** automatically attaches either the Candidate/Examiner `Authorization: Bearer <token>` header or the Admin `X-CSRF-Token` header + `withCredentials` cookie.
3. **Express Middleware** validates security headers, CORS origin, JSON body size, rate limits, and authentication (`protect` or `requireAdminSession`).
4. **Route (`*.routes.js`)** checks role permission (`authorize('admin')`, etc.) and calls the controller.
5. **Controller (`*.controller.js`)** extracts HTTP params/body and delegates business logic to the service.
6. **Service (`*.service.js`)** enforces rules (deadlines, encryption, eligibility, ownership), reads/writes Mongoose models, and throws typed `ServiceError` instances.
7. **Error Handler** converts errors into consistent JSON responses without leaking stack traces or secrets.

---

## 🔀 Data Flow Diagrams (DFD)

### DFD Level 0 — Context Diagram

Shows every external actor interacting with QuizSphere as a single system boundary.

```mermaid
flowchart LR
    Visitor["Public Visitor"]
    Candidate["Candidate (Student)"]
    Examiner["Examiner (Faculty)"]
    Admin["Administrator"]

    QS(("0.0 QuizSphere Platform"))

    Visitor -->|"Registration data, Feedback form"| QS
    QS -->|"Public courses, academic options, confirmation"| Visitor

    Candidate -->|"Login, exam start, autosave answers, submit"| QS
    QS -->|"Eligible quizzes, questions (no answers), timer, score, leaderboard"| Candidate

    Examiner -->|"Login, quiz drafts, encrypted questions, review & edit requests"| QS
    QS -->|"Quiz status, stats, analytics, edit permission outcomes"| Examiner

    Admin -->|"Portal login, approvals, scheduling, live controls, config, user ops"| QS
    QS -->|"Audit trails, global analytics, feedback inbox, session status"| Admin
```

### DFD Level 1 — Internal Processes & Data Stores

Breaks the platform down into its 6 core functional processes and 6 logical MongoDB data stores.

```mermaid
flowchart TB
    Candidate["Candidate"]
    Examiner["Examiner"]
    Admin["Administrator"]
    Visitor["Public Visitor"]

    P1(("1.0 Auth & Session Mgmt"))
    P2(("2.0 Quiz & Question Authoring"))
    P3(("3.0 Approval & Scheduling"))
    P4(("4.0 Exam Delivery & Autosave"))
    P5(("5.0 Grading & Analytics"))
    P6(("6.0 Admin Config & Support"))

    D1[("D1: Users")]
    D2[("D2: Quizzes & Deployments")]
    D3[("D3: Questions (Encrypted Answers)")]
    D4[("D4: Exam Sessions")]
    D5[("D5: Admin Sessions & Audit Logs")]
    D6[("D6: Courses, Settings, Feedback, Notifications")]

    Visitor --> P1
    Visitor --> P6
    Candidate --> P1
    Candidate --> P4
    Examiner --> P1
    Examiner --> P2
    Admin --> P1
    Admin --> P3
    Admin --> P6

    P1 <--> D1
    P1 <--> D5

    P2 -->|"Save quiz metadata"| D2
    P2 -->|"Encrypt & store answers"| D3
    P2 -->|"Submit for review / edit request"| D2

    P3 -->|"Approve / schedule / pause / extend"| D2
    P3 -->|"Notify eligible candidates"| D6
    P3 -->|"Record audit event"| D5

    P4 -->|"Check eligibility & window"| D2
    P4 -->|"Fetch questions (sans answer)"| D3
    P4 <-->|"Create & clientSeq autosave"| D4
    P4 -->|"Trigger scoring on submit"| P5

    P5 -->|"Decrypt correct answers"| D3
    P5 <-->|"Store score & response breakdown"| D4
    P5 -->|"Score, insights, leaderboard"| Candidate
    P5 -->|"Examiner & global analytics"| Examiner
    P5 -->|"Platform performance reports"| Admin

    P6 <--> D6
    P6 <--> D1
    P6 -->|"Log academic detail changes"| D5
```

---

## 🔄 Lifecycle & Sequence Diagrams

### 1. Quiz & Exam Deployment State Machine

```mermaid
stateDiagram-v2
    [*] --> DRAFT: Examiner creates quiz

    state "Quiz Approval Status (Quiz.status)" as QuizLifecycle {
        DRAFT --> REVIEW: Examiner submits for review
        REVIEW --> APPROVED: Admin approves (requires questions)
        APPROVED --> APPROVED: Edit permission (none -> pending -> granted)
    }

    APPROVED --> SCHEDULED: Deployment scheduled

    state "Exam Deployment Status (ExamDeployment.status)" as DeployLifecycle {
        SCHEDULED --> UPCOMING: Approaching window
        UPCOMING --> LIVE: Start time reached
        LIVE --> PAUSED: Admin pauses exam
        PAUSED --> LIVE: Admin resumes exam
        LIVE --> COMPLETED: End time reached or Force Submit
        COMPLETED --> ARCHIVED: Archived by admin
    }

    ARCHIVED --> [*]
```

### 2. Dual Authentication Flow (Bearer JWT vs. Admin Cookie + CSRF)

QuizSphere intentionally isolates **Administrator sessions** from **Candidate/Examiner sessions**.

```mermaid
sequenceDiagram
    actor User as Candidate / Examiner
    actor Adm as Administrator
    participant FE as React Frontend
    participant API as Express API
    participant DB as MongoDB

    rect rgb(245, 245, 240)
    Note over User,DB: Candidate / Examiner Authentication (Bearer JWT)
    User->>FE: Enter email & password (/login)
    FE->>API: POST /api/auth/login
    API->>DB: Verify bcrypt hash + check loginThrottle
    DB-->>API: User active & valid
    API-->>FE: Signed HS256 JWT + user profile
    FE->>FE: Store in localStorage ("userInfo")
    FE->>API: Subsequent calls with Authorization: Bearer <jwt>
    API->>DB: Verify JWT + passwordChangedAt + isActive
    end

    rect rgb(254, 249, 215)
    Note over Adm,DB: Administrator Authentication (HttpOnly Cookie + CSRF)
    Adm->>FE: Navigate to ADMIN_PORTAL_PATH
    FE->>API: POST /api/admin/auth/portal-check
    API-->>FE: { isAdminPortal: true }
    Adm->>FE: Submit admin credentials
    FE->>API: POST /api/admin/auth/login
    API->>DB: Check throttle + bcrypt + create AdminSession (jti) + AuditLog
    API-->>FE: Set-Cookie: qs_admin_session (HttpOnly, SameSite) + csrfToken in JSON
    FE->>FE: Keep profile & csrfToken in memory only (no localStorage)
    FE->>API: Unsafe requests send Cookie + X-CSRF-Token header
    API->>DB: Verify session exists, not revoked, not expired + CSRF matches
    end
```

### 3. Exam Attempt, Conflict-Safe Autosave & Server-Side Scoring

```mermaid
sequenceDiagram
    actor C as Candidate
    participant FE as CandidateAttemptPage
    participant API as Session API
    participant Score as Scoring Service
    participant DB as MongoDB

    C->>FE: Click "Start quiz"
    FE->>API: POST /api/attempts { deploymentId }
    API->>DB: Verify eligibility + time window + attempt limit
    API->>DB: Insert ExamSession (partial unique index prevents duplicate in_progress)
    API-->>FE: Attempt + serverNow + deadline + autoSaveSeq
    FE->>API: GET /api/quizzes/:quizId/questions
    API-->>FE: Ordered questions (correctAnswerEncrypted stripped!)

    loop While Answering (600ms debounced autosave)
        C->>FE: Selects option
        FE->>API: PATCH /api/attempts/:id/save { responses, clientSeq }
        API->>DB: Reject if clientSeq <= autoSaveSeq (prevents stale overwrites)
        API-->>FE: { saved }
    end

    C->>FE: Click "Submit quiz" (or timer / 3rd violation triggers submit)
    FE->>API: POST /api/attempts/:id/submit { responses }
    API->>Score: Grade attempt on server
    Score->>DB: Fetch Question docs
    Score->>Score: Decrypt correctAnswerEncrypted (AES-256-GCM)
    Score->>Score: Apply equal/individual marks & negative marking
    API->>DB: Persist final score, status="submitted", endTime
    API-->>FE: Evaluated result + per-question feedback
```

---

## 🗄 Database ER Diagram & Indexes

Derived directly from the Mongoose schemas in `backend/src/modules/**/*.model.js`:

```mermaid
erDiagram
    COURSE ||--o{ USER : "enrolls (candidates)"
    COURSE ||--o{ QUIZ : "categorizes"
    USER ||--o{ QUIZ : "authors (examiner)"
    QUIZ ||--o{ QUESTION : "contains"
    QUIZ ||--o{ EXAM_DEPLOYMENT : "deployed as"
    USER ||--o{ EXAM_DEPLOYMENT : "creates / approves"
    USER ||--o{ EXAM_SESSION : "attempts (candidate)"
    EXAM_DEPLOYMENT ||--o{ EXAM_SESSION : "records"
    USER ||--o{ ADMIN_SESSION : "holds"
    USER ||--o{ NOTIFICATION : "receives"
    USER ||--o{ AUDIT_LOG : "acts / targeted"

    USER {
        ObjectId _id PK
        string name
        string email UK
        string password "bcrypt hash"
        string role "admin | examiner | candidate"
        ObjectId course FK
        string universityCampus
        string branch
        number semester "1..8"
        string section
        boolean isActive
        date passwordChangedAt
    }

    COURSE {
        ObjectId _id PK
        string name UK
        string description
        boolean isActive
    }

    QUIZ {
        ObjectId _id PK
        string title
        ObjectId course FK
        ObjectId examiner FK
        number totalMarks
        string markDistributionType "equal | individual"
        string status "DRAFT | REVIEW | APPROVED"
        string updatePermissionStatus "none | pending | granted"
        boolean isActive
    }

    EXAM_DEPLOYMENT {
        ObjectId _id PK
        ObjectId quiz FK
        number duration "minutes"
        date startTime
        date endTime
        boolean allowRetake
        number maxAttempts
        string status "SCHEDULED | UPCOMING | LIVE | COMPLETED | ARCHIVED"
        boolean isPaused
        string broadcastMessage
        string universityCampus
        string branch
        number semester
        string section
    }

    QUESTION {
        ObjectId _id PK
        ObjectId quiz FK
        string text
        array options
        string correctAnswerEncrypted "AES-256-GCM"
        number marks
        number negativeMarks
        number order
    }

    EXAM_SESSION {
        ObjectId _id PK
        ObjectId candidate FK
        ObjectId examDeployment FK
        date startTime
        date endTime
        number score
        string status "not_started | in_progress | submitted | auto_submitted"
        array responses
        number totalCorrect
        number totalIncorrect
        number totalNegativeMarks
        number autoSaveSeq
    }

    ADMIN_SESSION {
        ObjectId _id PK
        string jti UK
        ObjectId user FK
        date expiresAt "TTL index"
        date revokedAt
    }

    AUDIT_LOG {
        ObjectId _id PK
        string action
        ObjectId actor FK
        string targetType "User | Quiz | AdminLogin"
        ObjectId targetId
        array changes
        string reason
    }

    SYSTEM_SETTING {
        ObjectId _id PK
        string type "campus | branch | semester | section"
        string value
        boolean isActive
    }

    NOTIFICATION {
        ObjectId _id PK
        ObjectId user FK
        string title
        string desc
        boolean isRead
    }

    FEEDBACK {
        ObjectId _id PK
        string name
        string email
        string subject
        string message
        boolean isRead
    }
```

### Critical MongoDB Indexes (Why They Matter)

| Collection | Index | Purpose |
| :--- | :--- | :--- |
| `Question` | `{ quiz: 1, order: 1 }` (`quiz_order`) | Fast question loading in display order during exam start, autosave, submit, and builder load. |
| `ExamSession` | `{ candidate: 1, examDeployment: 1 }` (**unique, partial** `status: 'in_progress'`) | Database-level guarantee that a candidate can never open two simultaneous active sessions for the same exam while still supporting retakes. |
| `ExamSession` | `{ startTime: 1, _id: 1 }` (**partial** `status: 'in_progress'`) | Efficient sweep of stale/expired in-progress sessions. |
| `ExamSession` | `{ candidate: 1, examDeployment: 1, status: 1 }` | Fast attempt-limit enforcement and candidate history queries. |
| `ExamSession` | `{ examDeployment: 1, status: 1 }` | Active-session guards on question edits, examiner stats, leaderboard, and analytics. |
| `AdminSession` | `{ expiresAt: 1 }` (**TTL `expireAfterSeconds: 0`**) | Automatic cleanup of expired admin sessions by MongoDB. |
| `AuditLog` | `{ targetType: 1, targetId: 1, createdAt: -1 }` & `{ action: 1, createdAt: -1 }` | Fast chronological lookup of security and academic correction logs. |
| `SystemSetting` | `{ type: 1, value: 1 }` (**unique**) | Prevents duplicate campus/branch/semester/section entries. |

---

## 🛠 Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React `19.2`, Vite `8.0`, Tailwind CSS `4.2`, React Router `7.14`, Axios `1.14`, Recharts `3.8`, Lucide React `1.7` |
| **Backend** | Node.js (ES Modules), Express `5.2`, Mongoose `9.3`, `bcrypt` `6.0`, `jsonwebtoken` `9.0`, `helmet` `9.0`, `cors` `2.8`, `express-rate-limit` `8.7`, `express-validator` `7.3`, `cookie-parser`, `morgan` |
| **Database** | MongoDB (local instance or MongoDB Atlas) |
| **Cryptography** | Node.js built-in `crypto` (AES-256-GCM authenticated encryption for question answers) |
| **Testing & QA** | Node.js native test runner (`node --test`), ESLint `9.39`, custom load-test suite (`backend/load-test/`) |

---

## 📂 Project Structure

```text
QuizSphere/
├── backend/
│   ├── server.js                          # Entry point: validates env, connects DB, seeds admin/settings
│   ├── scripts/
│   │   ├── sweepExpiredSessions.js        # CLI to auto-submit expired in-progress attempts
│   │   ├── migrateLegacyQuizStatus.js     # One-time migration for legacy quiz status records
│   │   └── migrateProfileImages.js        # Moves legacy profile images to /uploads
│   ├── load-test/                         # Load testing, CPU profiling & integrity verification scripts
│   ├── test/                              # 28 unit & regression test files (node --test)
│   ├── test-integration/                  # Integration tests (*.int.js)
│   ├── uploads/                           # Stored user profile images (served with cross-origin policy)
│   ├── .env.example                       # Template environment variables
│   └── src/
│       ├── app.js                         # Express app factory (Helmet, CORS, limits, routes, errors)
│       ├── config/
│       │   ├── db.js                      # Mongoose connection setup
│       │   └── security.js                # Central security constants & startup validation
│       ├── routes/index.js                # Mounts all feature routers under /api
│       ├── shared/
│       │   ├── errors/                    # ServiceError & standardized error responder
│       │   ├── middleware/                # auth.js, rateLimiter.js, errorHandler.js
│       │   └── utils/                     # encryption.js, examEligibility.js, seedAdmin.js, validatePassword.js
│       └── modules/                       # Feature modules (Routes -> Controller -> Service -> Model)
│           ├── admin/                     # Cookie sessions, login throttling, portal check
│           ├── audit/                     # Append-only AuditLog model & recordAudit helper
│           ├── auth/                      # Candidate & examiner registration/login
│           ├── courses/                   # Course catalogue CRUD
│           ├── exam-sessions/             # Start, clientSeq autosave, deadline, scoring service
│           ├── feedback/                  # Public submission & admin inbox
│           ├── notifications/             # User notification feed & mark-all-read
│           ├── questions/                 # Encrypted question CRUD, reorder, duplicate, bulk import
│           ├── quizzes/                   # Quiz lifecycle, ExamDeployment, live exam controls
│           ├── settings/                  # Campuses, branches, semesters, sections
│           └── users/                     # Profile, admin user ops, academic detail audit history
├── frontend/
│   ├── .env.example                       # Optional VITE_API_BASE_URL
│   ├── vite.config.js                     # Dev proxy for /api & /uploads -> localhost:5000
│   ├── test/                              # 11 frontend unit test files (node --test)
│   └── src/
│       ├── app/                           # AppProviders & AppRoutes (createBrowserRouter)
│       ├── components/                    # Reusable UI kit, charts, dialogs, AppShell, logo
│       ├── context/                       # ThemeContext (light/dark) & Auth compatibility wrapper
│       ├── hooks/                         # useDatasets, useMediaQuery, useNotices, useNow, useTabParam
│       ├── pages/Dashboard.jsx            # Role dispatcher (Candidate / Examiner / Admin redirect)
│       ├── services/                      # apiClient.js + shared API modules
│       ├── utils/                         # academicOptions, formatClock, dayLabel, quizStatus
│       └── features/                      # Self-contained UI modules
│           ├── admin/                     # PortalGate, AdminLogin, 6 dashboard sections
│           ├── auth/                      # LandingPage, LoginPage, RegisterPage, AuthContext
│           ├── candidate/                 # Overview, Quizzes, Attempts, Analytics, Leaderboard, Notices
│           ├── chatbot/                   # In-app help widget
│           ├── exam/                      # Instructions, AttemptRunner, ResultPage, QuestionBuilder
│           ├── examiner/                  # Overview, Quizzes list, 4-step QuizWizard
│           └── profile/                   # ProfileEditor
├── docs/screenshots/                      # Embedded README UI screenshots
├── scripts/coverage-html.mjs              # Generates HTML coverage report from LCOV
├── CONTRIBUTING.md
└── LICENSE
```

---

## 🚀 Getting Started (Step-by-Step)

Follow these steps to run QuizSphere locally in **under 5 minutes**.

### 1. Prerequisites

- **Node.js `v20+`** (required for built-in `node --test` and ESM support)
- **npm** (bundled with Node.js)
- **MongoDB** (local MongoDB Community Server *or* a free MongoDB Atlas cluster)

### 2. Clone & Install Dependencies

```bash
git clone https://github.com/SauravPandey56/QuizApplication.git
cd QuizSphere

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### 3. Generate Strong Local Secrets

Never reuse example secrets in real deployments. Run this quick Node.js one-liner twice (or use both outputs) to generate cryptographically secure secrets:

```bash
# Generate a 64-hex-character (32-byte) ENCRYPTION_KEY
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Generate a strong JWT_SECRET
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

### 4. Configure Environment Variables

Copy `backend/.env.example` to `backend/.env` and fill in your values:

```bash
cd ../backend
cp .env.example .env
```

Minimum required `backend/.env` for local development:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/quizsphere
JWT_SECRET=<paste-your-random-secret>
ENCRYPTION_KEY=<paste-your-64-hex-character-key>
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=StrongPassword@123
ADMIN_PORTAL_PATH=/secure-admin-portal
```

> **Frontend `.env` is optional locally:** `frontend/vite.config.js` already proxies `/api` and `/uploads` to `http://localhost:5000`. Create `frontend/.env` only if your backend runs on a different host/port (`VITE_API_BASE_URL=http://localhost:5000`).

### 5. Start the Backend & Frontend

Open **two terminals**:

```bash
# Terminal 1 — Backend API (http://localhost:5000)
cd backend
npm run dev
```

```bash
# Terminal 2 — Frontend App (http://localhost:5173)
cd frontend
npm run dev
```

### 6. Verify It Works

1. Open `http://localhost:5000/api/health` → should return `{"message":"API is running..."}`.
2. Open `http://localhost:5173/login` → Landing & Candidate/Examiner sign-in page.
3. Open `http://localhost:5173/secure-admin-portal` (or your custom `ADMIN_PORTAL_PATH`) → sign in with `ADMIN_EMAIL` & `ADMIN_PASSWORD`.

---

## ⚙ Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `PORT` | No | `5000` | Port for the Express API server. |
| `MONGO_URI` | **Yes** | — | MongoDB connection string (local or Atlas). |
| `JWT_SECRET` | **Yes** | — | HS256 signing secret (recommended ≥ 32 random chars; enforced in production). |
| `ENCRYPTION_KEY` | **Yes** | — | **Exactly 64 hex characters (32 bytes)** for AES-256-GCM answer encryption. |
| `ADMIN_EMAIL` | **Yes*** | — | Bootstrap email for the environment-managed primary administrator. |
| `ADMIN_PASSWORD` | **Yes*** | — | Bootstrap password meeting the platform password policy. |
| `ADMIN_PORTAL_PATH` | No | `/secure-admin-portal` | Frontend URL path for admin sign-in & dashboard (3–64 lowercase chars; avoids reserved prefixes). |
| `ADMIN_SESSION_TTL_MINUTES` | No | `30` | Admin cookie session lifetime (clamped `5–720`). |
| `ADMIN_JWT_SECRET` | No | `JWT_SECRET` | Optional separate signing secret for admin tokens (≥ 32 chars if set). |
| `ADMIN_LOGIN_WINDOW_MINUTES` | No | `15` | Sliding window for failed admin sign-in throttling. |
| `ADMIN_LOGIN_MAX_PER_EMAIL` | No | `5` | Max failed admin logins per email per window. |
| `ADMIN_LOGIN_MAX_PER_IP` | No | `10` | Max failed admin logins per IP per window. |
| `LOGIN_WINDOW_MINUTES` | No | `15` | Sliding window for candidate/examiner login throttling. |
| `LOGIN_MAX_FAILURES_PER_ACCOUNT_IP` | No | `5` | Failed logins per email + IP (prevents campus NAT lockouts!). |
| `LOGIN_MAX_FAILURES_PER_ACCOUNT` | No | `50` | Failed logins per email across all IPs (distributed protection). |
| `LOGIN_MAX_FAILURES_PER_IP` | No | `200` | Failed logins per IP across all accounts (credential-stuffing guard). |
| `LOGIN_MAX_REQUESTS_PER_IP` | No | `5000` | Raw login request flood ceiling per IP. |
| `CORS_ORIGINS` | **Prod** | *(empty)* | Comma-separated allowed frontend origins (required when `NODE_ENV=production`). |
| `TRUST_PROXY` | No | `0` | Exact number of reverse-proxy hops in front of Express (never `true`). |
| `COOKIE_SECURE` | No | `true` | Admin cookies are `Secure` by default; `false` is forbidden in production. |
| `NODE_ENV` | No | `development` | When `production`, security warnings become fatal startup errors. |

*\*Strongly recommended everywhere; startup errors in `NODE_ENV=production`.*

### Frontend (`frontend/.env`)

| Variable | Required | Default | Description |
| :--- | :---: | :--- | :--- |
| `VITE_API_BASE_URL` | No | *(empty)* | Leave empty for same-origin deployments or Vite dev proxy. Set to backend URL only for separate-origin setups. |

---

## 🔒 Security Architecture

QuizSphere was engineered with real university/institutional threat models in mind:

1. **Isolated Admin Cookie Sessions:** Admins cannot use `localStorage` Bearer tokens. Admin sign-in creates a server-side `AdminSession` row (`jti`), issues an `HttpOnly` cookie (`qs_admin_session`), requires an in-memory `X-CSRF-Token` header on state-changing requests, and supports immediate server-side revocation on logout or secret rotation.
2. **Campus-Safe Login Throttling:** Standard IP-only rate limiters accidentally lock out an entire computer lab behind one NAT IP. QuizSphere's MongoDB-backed login throttle tracks **failed** attempts primarily by `(email + IP)`, with higher ceilings per-account and per-IP, shared across horizontally scaled instances.
3. **AES-256-GCM Answer Encryption:** Correct answers are encrypted at rest as `correctAnswerEncrypted` before saving to MongoDB and are stripped from every candidate-facing question response. Only the server-side `scoring.service.js` decrypts them during evaluation.
4. **Immediate Token Invalidation (`passwordChangedAt`):** Password resets/changes invalidate previously issued JWTs immediately.
5. **Server-Authoritative Timing & Scoring:** Exam deadlines are computed on the server (`deadline` vs. `serverNow`). Client device clock tampering has zero effect on allowed time or grading.
6. **Concurrency-Safe Autosave (`clientSeq`):** Every autosave carries a monotonically increasing sequence number. Out-of-order/delayed HTTP requests with `clientSeq <= autoSaveSeq` are rejected so stale snapshots never overwrite newer answers.
7. **Append-Only Audit Trail (`AuditLog`):** Sensitive actions (admin login/failure/logout, user creation/deletion/blocking, quiz approval, force-submit, academic detail corrections) are recorded in an append-only collection with no update/delete API routes.
8. **Fail-Fast Startup Validation:** `validateSecurityConfig()` in `backend/src/config/security.js` verifies `JWT_SECRET`, `ADMIN_JWT_SECRET`, `ENCRYPTION_KEY`, `CORS_ORIGINS`, `COOKIE_SECURE`, `ADMIN_PORTAL_PATH`, and `ADMIN_PASSWORD` at boot—printing warnings in development and refusing to start in production.
9. **HTTP Hardening:** `x-powered-by` disabled, Helmet headers with `frame-ancestors 'none'`, explicit `TRUST_PROXY` hop count to prevent `X-Forwarded-For` spoofing, strict JSON payload limits (`100kb` global, `4mb` profile image upload).

---

## 📡 API Reference

All routes are mounted under **`/api`**.

### Health
| Method | Endpoint | Auth | Description |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | API health check. |

### Candidate & Examiner Auth (`/api/auth`)
| Method | Endpoint | Auth | Description |
| :---: | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public (rate-limited) | Register a new candidate or examiner account. |
| `POST` | `/api/auth/login` | Public (throttled) | Authenticate and receive Bearer JWT + profile. |
| `GET` | `/api/auth/me` | Authenticated | Fetch current authenticated user profile. |

### Admin Portal Auth (`/api/admin/auth`)
| Method | Endpoint | Auth | Description |
| :---: | :--- | :--- | :--- |
| `POST` | `/api/admin/auth/portal-check` | Public | Checks whether a URL path matches `ADMIN_PORTAL_PATH`. |
| `POST` | `/api/admin/auth/login` | Public (DB-throttled) | Sign in as admin; sets HttpOnly cookie & returns `csrfToken`. |
| `GET` | `/api/admin/auth/me` | Admin Session | Restore current admin session & CSRF token. |
| `POST` | `/api/admin/auth/logout` | Admin Session | Revoke server-side session & clear cookie. |

### Quizzes & Live Controls (`/api/quizzes`)
| Method | Endpoint | Role | Description |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/quizzes` | Any Auth | Paginated quiz/deployment listing (scoped by role & eligibility). |
| `POST` | `/api/quizzes` | `examiner`, `admin` | Create a new quiz draft. |
| `GET` | `/api/quizzes/examiner-stats` | `examiner`, `admin` | Aggregated candidate & score statistics for examiner quizzes. |
| `GET` | `/api/quizzes/:id` | Any Auth | Fetch single quiz/deployment details. |
| `PUT` | `/api/quizzes/:id` | `examiner`, `admin` | Update quiz metadata. |
| `DELETE` | `/api/quizzes/:id` | `admin` | Delete quiz and its associated questions. |
| `PUT` | `/api/quizzes/:id/submit-review` | `examiner` | Submit `DRAFT` quiz for admin review. |
| `PUT` | `/api/quizzes/:id/approve` | `admin` | Approve `REVIEW` quiz for scheduling/delivery. |
| `PUT` | `/api/quizzes/:id/schedule` | `admin`, `examiner` | Set/update exam deployment window & targeting. |
| `PUT` | `/api/quizzes/:id/postpone` | `admin` | Postpone a scheduled exam deployment. |
| `PUT` | `/api/quizzes/:id/pause` | `admin` | Pause or resume a live exam. |
| `PUT` | `/api/quizzes/:id/extend` | `admin` | Add extra minutes to a live exam. |
| `PUT` | `/api/quizzes/:id/broadcast` | `admin` | Broadcast a live announcement banner to candidates. |
| `PUT` | `/api/quizzes/:id/force-submit` | `admin` | Force-submit all active attempts immediately. |
| `POST` | `/api/quizzes/:id/request-update` | `examiner` | Request edit permission on a locked/approved quiz. |
| `POST` | `/api/quizzes/:id/handle-permission` | `admin` | Grant or deny an examiner's edit request. |

### Questions (`/api/quizzes/:quizId/questions`)
| Method | Endpoint | Role | Description |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/quizzes/:quizId/questions` | Any Auth | Ordered questions (encrypted answers stripped for candidates). |
| `POST` | `/api/quizzes/:quizId/questions` | `examiner`, `admin` | Add a single encrypted question. |
| `POST` | `/api/quizzes/:quizId/questions/bulk` | `examiner`, `admin` | Bulk import multiple validated questions. |
| `PUT` | `/api/quizzes/:quizId/questions/reorder` | `examiner`, `admin` | Persist new question display order. |
| `PUT` | `/api/quizzes/:quizId/questions/:questionId` | `examiner`, `admin` | Update an existing question. |
| `DELETE` | `/api/quizzes/:quizId/questions/:questionId` | `examiner`, `admin` | Delete a question. |
| `POST` | `/api/quizzes/:quizId/questions/:questionId/duplicate` | `examiner`, `admin` | Clone a question server-side (retains encrypted answer). |

### Exam Attempts & Scoring (`/api/attempts`)
| Method | Endpoint | Role | Description |
| :---: | :--- | :--- | :--- |
| `GET` | `/api/attempts` | Any Auth | Attempt history (scoped by user role). |
| `GET` | `/api/attempts/leaderboard` | Any Auth | Cross-campus top attempt rankings. |
| `POST` | `/api/attempts` | `candidate` | Start or resume an attempt (enforces eligibility & unique active session). |
| `GET` | `/api/attempts/:attemptId` | Any Auth | Retrieve attempt state or evaluated result. |
| `PATCH` | `/api/attempts/:attemptId/save` | `candidate` | Conflict-safe autosave (`clientSeq` guarded). |
| `POST` | `/api/attempts/:attemptId/submit` | `candidate` | Finalize attempt & compute server-side score. |

### Users, Courses, Settings, Notifications & Feedback
| Module | Method & Path | Role | Description |
| :--- | :--- | :--- | :--- |
| **Users** | `PUT /api/users/profile` | Any Auth | Update own profile, password, or photo (4 MB limit). |
| **Users** | `GET /api/users` | `admin` | List all users. |
| **Users** | `POST /api/users/create` | `admin` | Admin-provisioned candidate or examiner account. |
| **Users** | `GET /api/users/performance` | `admin` | Platform-wide completed attempts for analytics. |
| **Users** | `PUT /api/users/:id/toggle-block` | `admin` | Block or restore user access. |
| **Users** | `DELETE /api/users/:id` | `admin` | Permanently delete a user account. |
| **Users** | `PUT /api/users/:id/academic-details` | `admin` | Audited correction of campus/branch/semester/section. |
| **Users** | `GET /api/users/:id/academic-details/history` | `admin` | Fetch academic detail audit history for a user. |
| **Courses** | `GET /api/courses` | Public | List active courses. |
| **Courses** | `POST /api/courses` | `admin`, `examiner` | Create a new course. |
| **Courses** | `DELETE /api/courses/:id` | `admin` | Deactivate a course. |
| **Settings** | `GET /api/settings` | Public | List academic options (campus, branch, semester, section). |
| **Settings** | `POST /api/settings` · `DELETE /api/settings/:id` | `admin` | Add or remove academic options. |
| **Notifications** | `GET /api/notifications` · `PUT /api/notifications/read-all` | Any Auth | List notifications or mark all as read. |
| **Feedback** | `POST /api/feedback` | Public | Submit contact/bug report/support message. |
| **Feedback** | `GET /api/feedback` · `GET /api/feedback/unread-count` · `PUT /api/feedback/:id/read` · `DELETE /api/feedback/:id` | `admin` | Manage support inbox. |

---

## 🧪 Testing, Load Testing & Maintenance Scripts

### Automated Tests & Coverage

```bash
# Backend unit & regression tests (28 test files)
cd backend
npm test

# Backend integration tests
npm run test:integration

# Backend full suite with coverage (writes coverage/lcov.info)
npm run test:coverage

# Frontend unit tests (11 test files)
cd ../frontend
npm test

# Frontend lint & production build
npm run lint
npm run build
```

Generate a browsable HTML report from LCOV output using `scripts/coverage-html.mjs`:

```bash
node scripts/coverage-html.mjs
```

### Backend Operational CLIs

| Command (`backend/`) | Purpose |
| :--- | :--- |
| `npm run sweep:sessions` | Runs `scripts/sweepExpiredSessions.js` to finalize/auto-submit stale expired `in_progress` exam sessions. |
| `npm run migrate:legacy-quiz-status` | Runs `scripts/migrateLegacyQuizStatus.js` to backfill missing/legacy quiz approval statuses (audited). |
| `node scripts/migrateProfileImages.js` | Migrates legacy inline/base64 profile images to `/uploads` on disk. |

### Load Testing (`backend/load-test/`)

Includes scripts for seeding large synthetic datasets (`seed.mjs`), running staged load tests (`run-stage.sh`), profiling CPU (`profile.mjs`, `analyzeCpuProfile.mjs`), monitoring MongoDB (`monitorDb.mjs`), and verifying post-load data integrity (`verify-integrity.mjs`).

---

## ✅ Production Deployment Checklist

- [ ] Set `NODE_ENV=production` so insecure config warnings fail startup immediately.
- [ ] Provide strong, unique random values (≥ 32 chars) for `JWT_SECRET` and a dedicated `ADMIN_JWT_SECRET`.
- [ ] Back up `ENCRYPTION_KEY` securely (64 hex chars). **Losing or rotating it without migration makes existing encrypted answers unreadable.**
- [ ] Set `CORS_ORIGINS` to your exact HTTPS frontend origin(s), comma-separated (no trailing slash).
- [ ] Keep `COOKIE_SECURE` enabled (default `true`) and serve both frontend and API over HTTPS.
- [ ] Set `TRUST_PROXY` to the **exact** number of reverse proxies (e.g., `1` behind Nginx/Render/ALB) — never `true`.
- [ ] Customize `ADMIN_PORTAL_PATH` to a non-default slug (3–64 lowercase chars).
- [ ] Ensure MongoDB indexes are synced (`Question.quiz_order`, `ExamSession` partial unique index, `AdminSession` TTL index).
- [ ] Schedule `npm run sweep:sessions` on a cron job to clean up abandoned expired attempts.
- [ ] Persist `backend/uploads/` on durable volume storage (or mount persistent disk) across container restarts.

---

## 🩺 Troubleshooting (Beginner FAQ)

| Symptom | Likely Cause | Fix |
| :--- | :--- | :--- |
| Server exits immediately naming `ENCRYPTION_KEY` | Missing key or not 64 hex chars | Generate a 32-byte hex key with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`. |
| MongoDB Atlas `querySrv ECONNREFUSED` | Local DNS resolver issue | `backend/server.js` already sets `8.8.8.8` & `1.1.1.1`. Verify firewall/ISP allows SRV lookups or use Atlas standard (non-SRV) URI. |
| Admin login fails or instantly logs out | `COOKIE_SECURE` over plain HTTP on non-localhost IP | Use `http://localhost` for local dev, or temporarily set `COOKIE_SECURE=false` in development only (never in production). |
| CORS blocked in browser console | Frontend origin not in `CORS_ORIGINS` | Add the exact origin (scheme + host + port) to `CORS_ORIGINS` in `backend/.env` and restart the API. |
| Candidate sees `"Not authorized"` after editing `.env` | `JWT_SECRET` changed or password updated | Sign out and sign back in; old Bearer tokens are invalidated automatically. |
| Cannot create a second active attempt | Partial unique index protecting `in_progress` session | Resume the existing attempt, submit it, or run `npm run sweep:sessions` if its deadline has passed. |
| Frontend build works but API returns `404` | Missing proxy or `VITE_API_BASE_URL` | In dev, ensure backend runs on `:5000` (matches `vite.config.js`). In separate-origin prod, set `VITE_API_BASE_URL`. |

---

## 🤝 Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](./CONTRIBUTING.md) before opening a Pull Request. Good first contributions include:

- Fixing responsive UI edge cases (e.g., Admin navbar wrapping at `768px` tablet width)
- Expanding unit & integration test coverage
- Improving accessibility (ARIA, keyboard navigation) and documentation
- Optimizing database queries and frontend bundle splitting

---

## 📄 License

This project is licensed under the **MIT License** — see [LICENSE](./LICENSE) for details.

---

<div align="center">

**Built & Maintained by Saurav Pandey**

[![GitHub](https://img.shields.io/badge/GitHub-SauravPandey56-181717?logo=github&logoColor=white)](https://github.com/SauravPandey56)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-sauravpandey56-0A66C2?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/sauravpandey56)

If QuizSphere helped you learn or build your assessment system, consider giving it a ⭐ on GitHub!

</div>
