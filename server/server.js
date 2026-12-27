require('dotenv').config();
const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const Database = require('./patterns/database');
const { registerObservers } = require('./patterns/observers');
const { auth } = require('./middleware/auth');
const { crudRouter, specs } = require('./routes/crud');
const { attachFaqServer } = require('./faq-server');

const app = express();
app.use(cors());
app.use(express.json());
app.get('/faq', (req, res) => {
  res.status(426).set('Upgrade', 'websocket').send('Upgrade to WebSocket to use the project FAQ.');
});

app.get('/api/health', async (req, res) => {
  try { await pool.query('SELECT 1'); res.json({ ok: true, db: 'connected' }); }
  catch (e) { res.status(500).json({ ok: false, db: 'error', error: e.message }); }
});

app.use('/api/auth', require('./routes/auth'));
for (const [path, spec] of Object.entries(specs)) app.use('/api/' + path, auth, crudRouter(spec));
app.use('/api/availability', auth, require('./routes/availability'));
app.use('/api/timetable', auth, require('./routes/timetable'));
app.use('/api/stats', auth, require('./routes/stats'));
app.use('/api/ai', auth, require('./routes/ai'));
app.use('/api/activity', auth, require('./routes/activity'));
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found' }));

// The website (HTML/CSS/JS) is served by this same server: open http://localhost:5000
app.use(express.static(path.join(__dirname, '..', 'frontend')));
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: 'Server error' }); });

const PORT = process.env.PORT || 5000;
registerObservers();   // Observer pattern: start listening to application events
pool.query('SELECT 1')
  .then(() => Database.getInstance().ensureSchema())
  .then(() => console.log('MySQL connected'))
  .catch((e) => console.error('MySQL connection FAILED: ' + e.message + '\n-> Start MySQL in XAMPP and import database/database.sql'));
const server = http.createServer(app);
attachFaqServer(server);
server.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
