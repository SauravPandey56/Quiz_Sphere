# QuizSphere – Open Source Online Assessment Platform

<p align="center">
  <h3 align="center">A Modern MERN Stack Based Online Assessment Platform</h3>
  <p align="center">
    Built for educational institutions and organizations to conduct secure, scalable, and efficient online assessments.
  </p>
</p>

---

## 📌 About the Project

QuizSphere was originally developed as a **college academic project** to simplify the process of conducting online examinations. It is now being actively enhanced into an **open-source project**, focusing on scalability, maintainability, and community-driven development.

The platform provides a complete online examination system with role-based access for **Administrators**, **Examiners**, and **Candidates**, enabling secure quiz creation, automated evaluation, result analysis, and performance tracking.

---

## 🚀 Main Features

### 🔐 Authentication & Security
- JWT Authentication with `passwordChangedAt` token invalidation
- Password hashing with `bcrypt` and complexity validation
- Rate-limited login and registration endpoints
- Role-Based Access Control (`admin`, `examiner`, `candidate`)
- AES-256-GCM encryption for stored question answers and exam responses

### 👨‍💼 Admin
- User management (create, block/unblock, delete)
- Course & system configuration (campuses, branches, sections)
- Quiz approval, scheduling, emergency exam controls (pause, extend, broadcast, terminate)
- Platform analytics & feedback management

### 👨‍🏫 Examiner
- 3-step Quiz Creation Wizard (draft, review submission, targeting, negative marking)
- Encrypted Question Bank editor (`QuestionEditorModal`)
- Update permission requests for approved/live quizzes
- Examiner-scoped student & score statistics

### 👨‍🎓 Candidate
- Eligibility-filtered upcoming and live exams
- Environment readiness check & fullscreen proctored exam runner
- Live countdown timer, question palette, mark-for-review, and debounced autosave with `clientSeq` conflict protection
- Instant evaluated results, score breakdown, leaderboard, and notifications

---

## 🛠️ Technology Stack

- **Frontend:** React 19, Vite 8, Tailwind CSS 4, React Router 7, Axios, Recharts, Lucide Icons
- **Backend:** Node.js (ESM), Express 5, Mongoose 9
- **Database:** MongoDB
- **Authentication & Security:** JWT (`jsonwebtoken`), `bcryptjs`, Node `crypto` (AES-256-GCM)
- **Testing & Quality:** Node built-in test runner (`node --test`), ESLint 9

---

## 🏗️ Architecture Summary

QuizSphere follows a **Modular Monolith + MVC + Service Layer** architecture:
- **Backend (`backend/src/`)**: Feature modules under `modules/` (`Routes → Controller → Service → Model`) supported by `shared/` middleware, errors, and utilities.
- **Frontend (`frontend/src/`)**: Feature modules under `features/` (`pages/`, `components/`, `hooks/`, `services/`) backed by a centralized Axios client (`services/apiClient.js`).

For a detailed breakdown of request lifecycles, exam state transitions, and how to extend the codebase, see [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## 📂 Project Folder Structure

```text
QuizSphere/
├── backend/
│   ├── server.js
│   ├── scripts/                 # Maintenance CLIs (e.g., migrateProfileImages.js)
│   ├── test/                    # Backend unit & regression tests
│   └── src/
│       ├── app.js               # Express app configuration
│       ├── config/              # Database connection
│       ├── routes/              # Central API router
│       ├── shared/              # Middleware, ServiceError, utilities
│       └── modules/             # Feature modules (auth, users, courses, quizzes, questions, exam-sessions, etc.)
├── frontend/
│   ├── index.html
│   └── src/
│       ├── app/                 # AppProviders & AppRoutes
│       ├── services/            # Centralized apiClient & shared API services
│       ├── features/            # Feature modules (auth, admin, examiner, candidate, exam, profile, chatbot)
│       ├── components/          # Shared UI, layout, and common components
│       ├── context/             # ThemeContext & compatibility wrappers
│       ├── pages/               # Role dashboard router
│       └── utils/               # Shared helpers (quizStatus.js)
├── ARCHITECTURE.md
├── README.md
└── LICENSE
```

---

## ⚙️ Prerequisites & Installation

- **Node.js** (v20+ recommended for `node --test` and ESM support)
- **npm**
- **MongoDB** (local instance or MongoDB Atlas connection string)

### 1. Clone the repository

```bash
git clone https://github.com/SauravPandey56/QuizApplication.git
cd QuizSphere
```

### 2. Install dependencies

```bash
cd backend
npm install

cd ../frontend
npm install
```

### 3. Configure Environment Variables

Create `backend/.env` based on `backend/.env.example`:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/quizsphere
JWT_SECRET=replace-with-a-long-random-secret
ENCRYPTION_KEY=0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=replace-with-a-strong-bootstrap-password
```

Optional `frontend/.env`:

```env
VITE_API_BASE_URL=http://localhost:5000
```

### 4. Start the Application

**Start Backend (`backend/`):**

```bash
npm run dev
```

**Start Frontend (`frontend/`):**

```bash
npm run dev
```

---

## 🧪 Test & Build Commands

**Backend tests (`backend/`):**

```bash
node --test
```

**Frontend production build (`frontend/`):**

```bash
npm run build
```

**Frontend lint (`frontend/`):**

```bash
npm run lint
```

---

## 👥 User Roles & Responsibilities

| Role | Responsibilities |
| --- | --- |
| **Admin** | Manages users, courses, and system settings; approves, schedules, and controls live quizzes; reviews feedback. |
| **Examiner** | Designs quizzes and encrypted question banks, submits quizzes for review, and monitors exam statistics. |
| **Candidate** | Attempts eligible live exams, completes proctored sessions with autosave, and reviews scores/leaderboards. |

---

## 🤝 Contributing

Contributions are welcome!

You can help by:
- Fixing bugs
- Improving documentation
- Enhancing UI/UX
- Developing new features
- Writing tests
- Optimizing APIs

Please read `CONTRIBUTING.md` before submitting a Pull Request.

---

## 📜 License

This project is licensed under the **MIT License**.

---

## 👨‍💻 Author

**Saurav Pandey**

- GitHub: https://github.com/SauravPandey56
- LinkedIn: https://www.linkedin.com/in/sauravpandey56

---

## ⭐ Support

If you like this project, consider giving it a ⭐ on GitHub.
