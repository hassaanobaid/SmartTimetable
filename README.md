# Smart Timetable Generator (HTML + CSS + JS, Node.js, Python AI)

Student: Hassaan Obaid | BSSE-5A | Roll No 018 | Software Construction and Development

| Part | Technology | Folder |
|---|---|---|
| Frontend (professional light theme) | plain HTML, CSS, JavaScript (no React) | `frontend/` |
| Backend and timetable algorithm | Node.js + Express | `server/` |
| AI assistant | Python (Flask) + a free AI API key | `ai-service/` |
| Database | MySQL (XAMPP), unchanged | `database/` |

How they connect:

    Browser (HTML/CSS/JS)  ->  Node.js server (port 5000 locally)  ->  MySQL
                                      |
                                      +-> Python AI service (port 8000 locally) -> free AI provider

The Node server also serves the website, so you only open one address: **http://localhost:5000**
The AI key stays inside `ai-service/.env` and never reaches the browser.
The Project FAQ widget uses fixed questions and answers held by the Node server; it does not require an AI key.

## Setup (Windows)

Extract the zip into a NEW folder (so nothing from your old project gets mixed in).

### 1. Database
Your `smart_timetable` database already exists, so do nothing. Just start **MySQL** in XAMPP.
(If you ever need to create it again, run `npm run setup-db` from `server/`, or create/select `smart_timetable` in phpMyAdmin before running `database/database.sql`.)
Optional demo data: select the database and run `database/sample_data.sql` once.

If your MySQL root user has a password, put it in `server/.env` as `DB_PASSWORD=...`.

### 2. Node.js server
    cd server
    npm install
    npm start
You should see "MySQL connected" and "Server running on http://localhost:5000".

### 3. Python AI service (second terminal)
    cd ai-service
    pip install -r requirements.txt
    python app.py
(If `python` is not recognized, try `py` instead of `python` and `py -m pip` instead of `pip`.)

### 4. Open the site
http://localhost:5000  (register an Admin account the first time)

Shortcut: double-click `install.bat` once, then `start.bat` each time. They only run the commands above.

## Getting a free AI key

Pick ONE provider, create a key, and paste it into `ai-service/.env` as `AI_API_KEY`. Then restart `python app.py`.

| Provider | Where to get the free key | In `.env` |
|---|---|---|
| Google Gemini | https://aistudio.google.com/apikey | `AI_PROVIDER=gemini` |
| Groq | https://console.groq.com/keys | `AI_PROVIDER=groq` |
| OpenRouter | https://openrouter.ai/keys | `AI_PROVIDER=openrouter` |

Free plans have limits. If you see "free AI limit was reached", wait a minute.
If you see "model not found", run `python list_models.py` and copy one of the listed ids into `AI_MODEL` in `.env`.
The AI page shows a green "AI service is ready" badge when everything works.

**Never upload `ai-service/.env` to GitHub.** The included `.gitignore` already excludes it. If a key leaks, delete it on the provider's website and create a new one.

## What the AI does

1. **Change availability by typing** (admin only). Write: `Dr. Ahmed Khan is not available on Monday morning`. The AI turns it into a proposal, the app checks the teacher name and time slots against the database, shows you a preview, and saves only after you click Apply.
2. **Ask about the timetable** (everyone). The app sends your department data (teachers, rooms, courses, timetable, and automatic problem checks) to the AI with your question. Example: `Check my data for problems`.

The timetable itself is still built by the algorithm in `server/scheduler.js`, not by the AI.

## Where things are

| I want to change... | File |
|---|---|
| Colors and fonts | `frontend/css/style.css` (variables at the top) |
| Header navigation tabs | `frontend/js/shell.js` (`TABS`) |
| Fields of Teachers, Rooms, Courses, Sections, Time slots | the matching `frontend/*.html` file (the `fields` list) and `server/routes/crud.js` (`specs`) |
| Email, password, name rules | `frontend/js/validators.js` and `server/validators.js` (keep both the same) |
| Timetable rules and algorithms (strategies) | `server/scheduler.js` |
| Threads | `server/workerPool.js` |
| Project FAQ client and socket server | `frontend/js/faq-client.js`, `server/faq-server.js` (`/faq` WebSocket on the app's HTTP port) |
| Node.js tests | `server/tests/` (run `npm test` from `server/`) |
| What the AI is told to do | `ai-service/prompts.py` |
| AI provider code | `ai-service/llm.py` |
| AI routes in Node | `server/routes/ai.js`, helpers in `server/aiHelpers.js` |

## Software construction features (for the viva)

| Requirement | Where |
|---|---|
| Design patterns (Singleton, Factory, Strategy, Observer) | `server/patterns/`, `server/scheduler.js`, `server/routes/crud.js` |
| Threads (worker_threads, strategies run in parallel) | `server/workerPool.js`, `server/workers/scheduleWorker.js` |
| All forms connected to MySQL, with validation | every page in `frontend/`, rules in `validators.js` (browser and server) |
| Activity log (Observer writes to the database) | `activity_log` table, Activity log page (admin) |
| Profile page (change name and password) | `frontend/profile.html`, `server/routes/auth.js` |
| Viva questions and code-change exercises | **`VIVA_GUIDE.md`** |

The `activity_log` table is created automatically when the server starts, so your existing database keeps working.

## Tests (no database or AI key needed)
From the project root:

    cd server
    npm test
    cd ..\ai-service
    python test_ai.py

The Node.js tests use the built-in `node:test` runner and live in `server/tests/`. They cover shared validation and the FAQ WebSocket protocol; `npm test` also runs the existing backend self-test.

## Deploy on Railway

This repository is configured to build the web/API service from the root `Dockerfile`. Connect the repository from Railway's GitHub option and keep the service root directory as `/`; the Docker build includes `server/`, `frontend/`, and the database schema.

1. Add a Railway MySQL service. In the web service's Variables, map `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, and `DB_NAME` to the database service's `MYSQLHOST`, `MYSQLPORT`, `MYSQLUSER`, `MYSQLPASSWORD`, and `MYSQL_DATABASE` variables. Set a strong `JWT_SECRET` in Railway Variables; production startup fails if it is missing.
2. Deploy the web service. The container runs `npm run setup-db` against `DB_NAME` before starting the app, creating the schema and default time slots idempotently.
3. Generate its domain under **Settings → Networking → Public Networking**. The frontend uses that same domain for the API and secure FAQ WebSocket.
4. Optional AI: add a second service from this repository with root directory `/ai-service` and its Dockerfile. Set its `PORT` to `8000`, add `AI_API_KEY` and provider settings to that service's Variables, then set the web service's `AI_SERVICE_URL` to `http://${{AI.RAILWAY_PRIVATE_DOMAIN}}:8000` (name the AI service `AI`). No public domain is needed for the AI service.

Never commit `.env` or put credentials in the repository. Railway environment variables are documented in [Railway Variables](https://docs.railway.com/variables); its [MySQL guide](https://docs.railway.com/databases/mysql) explains database service variables and connections.

## Project FAQ socket

The FAQ widget appears on the login, registration, and signed-in pages and uses a browser WebSocket connection to `/faq` on the Node server's existing HTTP port. The server stores its eight fixed questions and answers in `server/faq-server.js`; it serves the question list and answers without querying the database or AI service. The browser automatically selects `ws:` locally and `wss:` on HTTPS deployments.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Cannot reach the server" | Start the Node server: `cd server`, `npm start` |
| "MySQL connection FAILED" | Start MySQL in XAMPP; check `server/.env` |
| Page is blank or shows code | Open http://localhost:5000, not the HTML file directly |
| AI badge says "not running" | Start it: `cd ai-service`, `python app.py` |
| AI badge says "no API key" | Paste the key into `ai-service/.env`, restart the AI service |
| "provider rejected the request" | Key is wrong, or `AI_PROVIDER` does not match the key's provider |
| Port already in use | Change `PORT` in `server/.env`; locally the FAQ shares that same port. The optional AI service uses `AI_PORT` in `ai-service/.env` and `AI_SERVICE_URL` in `server/.env`. |
