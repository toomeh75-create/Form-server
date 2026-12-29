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

// ===== VAPID =====
const VAPID_PUBLIC_KEY  = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LFgDzkrxZJjSgSnfckjBJuBkr3qBUYIHBQFLXYp5Nksh8U';
const VAPID_PRIVATE_KEY = 'UUxI4O8-FbRouAevSmBQ6o18hgE4nSG3qwvJTfKc-ls';
const VAPID_EMAIL       = 'mailto:toomeh75@gmail.com';

webPush.setVapidDetails(VAPID_EMAIL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY);

// ===== TELEGRAM =====
const TELEGRAM_BOT_TOKEN = '9261611580:AAHb3VMHgO0ly8qPetz8igxr5uzZfDlNB_I';
const TELEGRAM_CHAT_ID   = '6762656724';

async function sendTelegramAlert(entry) {
  const text = `📞 INCOMING SUBMISSION\n${entry.firstName} ${entry.lastName}\nTime: ${new Date(entry.timestamp).toLocaleString()}`;
  const url = `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`;
  try {
    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: TELEGRAM_CHAT_ID,
        text: text,
        disable_notification: false
      })
    });
    console.log('Telegram alert sent');
  } catch (err) {
    console.error('Telegram failed:', err.message);
  }
}

let submissions = [];
let pushSubscriptions = [];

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
  sendTelegramAlert(entry);
  res.json({ success: true, entry });
});

function sendPushToAdmins(entry) {
  const payload = JSON.stringify({
    title: '📞 Incoming Submission',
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

app.post('/api/subscribe', (req, res) => {
  if (req.body && req.body.endpoint) {
    pushSubscriptions.push(req.body);
  }
  res.status(201).json({ success: true, count: pushSubscriptions.length });
});

app.get('/api/submissions', (req, res) => res.json(submissions));

app.get('/health', (req, res) =>
  res.json({ status: 'ok', submissions: submissions.length, subscribers: pushSubscriptions.length })
);

io.on('connection', (socket) => {
  socket.emit('all-submissions', submissions);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running on 0.0.0.0:${PORT}`);
});
