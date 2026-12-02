# PortiAI — AI Portfolio Builder, Publishing & PDF Studio

PortiAI is a full-stack MERN SaaS platform for students, freshers, job seekers, developers, UI/UX designers, and professionals to create, analyze, publish, download, and share standout portfolios.

---

## Core Platform Capabilities

1. **Professional 3-Panel Portfolio Builder (`/dashboard/portfolio/:id/edit`)**
   - **Left Sidebar (11 Structured Sections)**: *Basic Information, About Me, Skills, Projects, Experience, Education, Blog, Social Links, Appearance, Section Ordering,* and *Settings*.
   - **Focused Center Editor**: Renders **only** the selected section at a time with clear labels, validation badges, collapsible subsections, Media Library integration, and contextual **Ask Alexa** hooks.
   - **Wide Live Preview Stage**: Real-time interactive preview across **Desktop**, **Tablet**, **Mobile**, and **Fullscreen Expand** modes — with direct **Download Portfolio PDF**, **Copy Portfolio Link**, and **View Published Portfolio** actions.
   - **Studio Top Toolbar**: Inline editable portfolio name, Draft/Published status badge, **Undo / Redo** (`Ctrl+Z` / `Ctrl+Y`), live autosave indicator, Analyze shortcut, Preview, **Download Portfolio PDF**, and **Publish Portfolio**.

2. **106 Live-Rendered Templates with Zero Content Loss (`/templates` & `/dashboard/templates`)**
   - **6 Free Forever** foundational templates + **100 Premium** combinations built from **10 structural layouts × 10 visual styles**.
   - **Strict Content vs. Presentation Separation**: Switching templates (`PATCH /api/portfolios/:id/template` or inside Builder Appearance) updates only layout/style presentation while preserving **100%** of user bio, portraits, skills, project galleries, experience, education, blog, and social links.

3. **Alexa — Global Personal AI Assistant (`GlobalAlexaAssistant` + `/api/ai/copilot`)**
   - Persistent floating assistant accessible across **every major page** (Homepage, `/features`, Template Gallery, Template Preview, Dashboard, Portfolio Builder, AI Project Builder, Blog Studio, Portfolio Analyzer, Pricing, Settings, and Publish Success).
   - **Dual Modes**:
     - **Context Mode**: Knows your current page, active portfolio, selected template, analyzer score, and active Builder field.
     - **General Chat Mode**: Career coaching, resume writing, English introductions, Frontend/Backend/Full-Stack skill roadmaps, interview preparation, project ideas, and programming explanations.
   - **Multilingual & Voice Input**: Understands **English, Hindi, and Hinglish**; supports browser `SpeechRecognition` (`en-IN` and `hi-IN`) with transcript review before sending.
   - **Strict Grounding & Safety**: Never fabricates employers, degrees, or metrics; asks explicit confirmation before replacing existing field text; never auto-publishes; enforces strict per-user backend isolation.

4. **Template-Styled Multi-Page Portfolio PDF Export (`GET /api/portfolios/:id/pdf` & `GET /api/public/:slug/pdf`)**
   - Generates a genuine, readable, multi-page A4 vector PDF document via `PDFKit` (never a renamed HTML or ZIP file).
   - Includes complete portfolio sections wherever available: **About**, **Skills & Core Stack**, **Projects** (with embedded cover/gallery screenshots and clickable Live Demo & GitHub URLs), **Experience**, **Education**, **Certifications & Achievements**, and **Contact & Links**.
   - Preserves the selected portfolio template's visual palette (light, dark, editorial, glass, obsidian, brutal, neon, noir, neumorph, monochrome), accent color, and font family with clean page breaks and `Page X of Y` footers.

5. **Reliable Portfolio Publishing & Shareable Public URLs (`/p/:slug`)**
   - Validates required fields, flushes unsaved edits to MongoDB first, generates/preserves collision-safe unique slugs (customizable via Builder **Settings**), and provides **Publish Portfolio**, **Copy Portfolio Link**, **View Published Portfolio**, and **Download Portfolio PDF** across the Editor, Portfolio Preview, Dashboard (`My Portfolios`), and Publish Success hub (`/dashboard/publish/:id`).
   - Unpublished drafts strictly return `404` on public endpoints.

6. **Clean 6-Section Homepage (`/`) & 12-Category Features Page (`/features`)**
   - **Homepage**: Focused 6-part structure — Hero with live animated Riya Mahra preview, **strictly 6 Featured Templates** + *View All Templates*, *How It Works* (3 steps), *Portfolio Examples*, *Final CTA*, and *Professional Footer*.
   - **`/features` Page**: Detailed showcase of all 12 platform capability categories.

---

## Step-by-Step Local Setup on Windows (10 / 11)

### 1. Prerequisites
- **Node.js v18.18+ or v20 LTS / v22 LTS**: Download and install from [https://nodejs.org](https://nodejs.org) (includes `npm`).
- **Database (Choose either option)**:
  - **Option A — MongoDB Atlas (Recommended)**: Free cloud cluster connection string (`mongodb+srv://...`), **OR**
  - **Option B — Local MongoDB Community Server**: Install MongoDB Community Server locally on port `27017` (or set `USE_LOCAL_MONGO=1` in `server\.env`).

---

### 2. Extract the Project ZIP
1. Right-click **`PortiAI-Final-Professional.zip`** on Windows and click **Extract All...** (for example to `C:\Projects\PortiAI`).
2. Open **PowerShell** or **Windows Terminal** inside the extracted folder:
   ```powershell
   cd C:\Projects\PortiAI
   ```

---

### 3. Configure Environment Files (`server\.env` & `client\.env`)

Copy the included `.env.example` templates in PowerShell:

```powershell
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Open **`server\.env`** in VS Code or Notepad and set your values:

```env
PORT=5000
NODE_ENV=development

# Option A: MongoDB Atlas URI
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/portiai?retryWrites=true&w=majority

# Option B: If running local MongoDB on Windows without Atlas, leave MONGODB_URI=mongodb://127.0.0.1:27017/portiai
# or set USE_LOCAL_MONGO=1

SESSION_SECRET=replace-with-any-long-random-string-at-least-32-chars
CLIENT_URL=http://localhost:5173,http://localhost:4173

# Optional — Google Gemini API key for live LLM generation alongside PortiAI's grounded assistant
GEMINI_API_KEY=

# Optional — Razorpay Test/Live keys (keep BILLING_DEV_UPGRADE=true for local one-click Premium testing)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
BILLING_DEV_UPGRADE=true
```

Verify **`client\.env`** points to your local backend port (`5000` by default):

```env
VITE_API_BASE_URL=http://localhost:5000/api
```
*(Tip: If you leave `VITE_API_BASE_URL=` empty during local dev, Vite automatically proxies `/api` and `/uploads` to `http://localhost:5000`.)*

---

### 4. Install Dependencies

Run in PowerShell from the project root:

```powershell
cd server
npm install

cd ..\client
npm install
cd ..
```

---

### 5. Start Backend & Frontend (Two Terminals)

**Terminal 1 — Start the Express API Server (`http://localhost:5000`)**:
```powershell
cd server
npm run dev
```
*(Or `npm start` for standard Node startup.)*

**Terminal 2 — Start the React + Vite Frontend (`http://localhost:5173`)**:
```powershell
cd client
npm run dev
```

Open your browser to: **`http://localhost:5173`**

---

### 6. Optional: Grant Administrator Console Access (`/admin`)
After registering an account in the browser, you can promote your account to `ADMIN` locally:

```powershell
cd server
npm run admin -- --grant --email you@example.com
```

---

### 7. Push to Your Own Brand-New GitHub Repository

This archive omits `.git` and private `.env` files so you can initialize a completely fresh repository under your own GitHub account:

```powershell
cd C:\Projects\PortiAI
git init
git add .
git commit -m "Initial commit: PortiAI Professional AI Portfolio SaaS"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-new-repo>.git
git push -u origin main
```

---

## Automated Test Suites & Production Build

All suites can be run locally to verify every route, export, and component:

```powershell
# 1. Backend E2E API, Auth, Template Preservation, Website ZIP & Alexa Privacy Suite (96 checks)
cd server
npm test

# 2. Frontend Unit & Architecture Tests (68 checks)
cd ..\client
npm test

# 3. SSR Smoke Render across all 106 Templates & Routes (153 component trees)
npm run smoke

# 4. Production Frontend Bundle Verification
npm run build
```

---

## Project Directory Structure

```text
PortiAI/
├── client/                         # React + Vite + Tailwind CSS Frontend
│   ├── public/                     # Static portraits & fallback assets
│   ├── scripts/                    # Env check & 153-tree SSR smoke suite
│   ├── src/
│   │   ├── components/
│   │   │   ├── alexa/              # GlobalAlexaAssistant (platform-wide personal AI)
│   │   │   ├── admin/              # RBAC Admin Console charts & controls
│   │   │   ├── editor/             # 11-section PortfolioForm, ProjectEditorModal, AiAssist
│   │   │   ├── marketing/          # Navbar, Footer, AnnouncementMarquee, CinematicHeroStage
│   │   │   ├── media/              # Reusable MediaLibraryModal & ImageLightbox
│   │   │   └── templates/          # TemplateGallery, TemplatePicker, TemplateCard
│   │   ├── context/                # AuthContext, AlexaContext, ThemeContext, ToastContext
│   │   ├── data/                   # 106-template catalogue (10 layouts × 10 styles + 6 free)
│   │   ├── layouts/                # MarketingLayout, DashboardLayout, AdminLayout
│   │   ├── pages/                  # Landing (6 templates), FeaturesPage (12 categories), Editor, etc.
│   │   ├── services/               # API, portfolio (ZIP/HTML/PDF), upload & blog clients
│   │   └── templates/              # Live PortfolioRenderer for all 106 templates
│   ├── tests/                      # Automated frontend unit tests
│   └── .env.example
├── server/                         # Node.js + Express + MongoDB Backend
│   ├── src/
│   │   ├── config/                 # Environment, DB & pricing configuration
│   │   ├── controllers/            # Auth, Portfolio, Public, AI/Alexa, Blog, Upload, Admin
│   │   ├── data/                   # Canonical server-side templateCatalogue.json
│   │   ├── middleware/             # Session auth (requireAuth / optionalAuth), Zod validate, rate limits
│   │   ├── models/                 # User, Portfolio, BlogPost, AiProject, Upload, Payment, etc.
│   │   ├── routes/                 # Express REST endpoints
│   │   └── services/               # websiteExportService (PKZIP + HTML), copilotService (Alexa), pdfService
│   ├── tests/                      # 96-check E2E integration test suite
│   └── .env.example
└── README.md
```
