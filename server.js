const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const webPush = require('web-push');

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

const io = new Server(server, {
  cors: { origin: "*", methods: ["GET", "POST"] }
});

// ===== KEYS =====
const VAPID_PUBLIC_KEY  = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const VAPID_PRIVATE_KEY = 'UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls';
const VAPID_EMAIL       = 'mailto:toomeh75@gmail.com';

webPush.setVapidDetails(VAPID_EMAIL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

let submissions = [];
let pushSubscriptions = [];

// Health check (for Render)
app.get('/health', (req, res) => {
  res.json({ status: 'ok', submissions: submissions.length, subscribers: pushSubscriptions.length });
});

// Get submissions
app.get('/api/submissions', (req, res) => {
  res.json(submissions);
});

// Submit form
app.post('/api/submit', (req, res) => {
  const { firstName, lastName } = req.body;
  if (!firstName || !lastName) {
    return res.status(400).json({ error: 'First and last name required' });
  }

  const entry = {
    id: Date.now() + '-' + Math.random().toString(36).substring(2, 8),
    firstName: String(firstName).trim(),
    lastName: String(lastName).trim(),
    timestamp: Date.now()
  };

  submissions.push(entry);
  io.emit('new-submission', entry);
  sendPushToAdmins(entry);

  res.json({ success: true, entry });
});

// Subscribe to push
app.post('/api/subscribe', (req, res) => {
  if (req.body && req.body.endpoint) {
    pushSubscriptions.push(req.body);
  }
  res.status(201).json({ success: true, count: pushSubscriptions.length });
});

function sendPushToAdmins(entry) {
  const payload = JSON.stringify({
    title: 'New submission',
    body: `${entry.firstName} ${entry.lastName}`,
    timestamp: entry.timestamp
  });

  pushSubscriptions.forEach(sub => {
    webPush.sendNotification(sub, payload).catch(err => {
      if (err.statusCode === 410 || err.statusCode === 404) {
        pushSubscriptions = pushSubscriptions.filter(s => s !== sub);
      }
    });
  });
}

io.on('connection', (socket) => {
  socket.emit('all-submissions', submissions);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on 0.0.0.0:${PORT}`);
});
