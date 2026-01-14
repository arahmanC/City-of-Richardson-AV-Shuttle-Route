
<!-- =============================
   BACKEND (server.js)
   ============================= -->
<!-- Save as: server.js -->
<script type="text/plain" data-filename="server.js">
import express from 'express';
import http from 'http';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: { origin: process.env.CORS_ORIGIN?.split(',') || '*', methods:["GET","POST"] }
});

app.use(cors({ origin: process.env.CORS_ORIGIN?.split(',') || '*'}));
app.use(express.json());

// ---- Persistence: SQLite (file path can be overridden with DB_PATH env)
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'data', 'pins.db');
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');
db.exec(`CREATE TABLE IF NOT EXISTS pins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  color TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  comment TEXT,
  created_at TEXT DEFAULT (datetime('now'))
)`);
const insertPin = db.prepare('INSERT INTO pins (email,color,lat,lng,comment) VALUES (?,?,?,?,?)');
const listPins = db.prepare('SELECT id,email,color,lat,lng,comment,created_at FROM pins ORDER BY id ASC');

// ---- REST API
app.get('/api/pins', (req,res)=>{
  const rows = listPins.all();
  res.json(rows);
});

app.post('/api/pins', (req,res)=>{
  const { email,color,lat,lng,comment } = req.body || {};
  if(!email || !color || typeof lat!== 'number' || typeof lng!=='number')
    return res.status(400).json({ error:'Invalid payload' });
  const info = insertPin.run(email,color,lat,lng,comment || null);
  const pin = { id: info.lastInsertRowid, email,color,lat,lng,comment: comment||'', created_at: new Date().toISOString() };
  io.emit('pin:created', pin);
  res.status(201).json(pin);
});

// (Optional) serve static front-end if placed in /public
app.use(express.static(path.join(__dirname, 'public')));

// ---- Realtime: Socket.IO events
io.on('connection', (socket)=>{
  socket.on('pin:create', (payload)=>{
    try{
      const { email,color,lat,lng,comment } = payload || {};
      if(!email || !color || typeof lat!== 'number' || typeof lng!=='number') return;
      const info = insertPin.run(email,color,lat,lng,comment || null);
      const pin = { id: info.lastInsertRowid, email,color,lat,lng,comment: comment||'', created_at: new Date().toISOString() };
      io.emit('pin:created', pin);
    }catch(err){ console.error('pin:create failed', err); }
  });
});

const PORT = process.env.PORT || 8080;
server.listen(PORT, ()=> console.log(`Server listening on :${PORT}`));
</script>
