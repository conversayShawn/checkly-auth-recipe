const express = require('express');
const jwt = require('jsonwebtoken');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');
const path = require('path');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const JWT_SECRET = 'demo-secret-change-in-production';
const users = new Map(); // in-memory user store

// Register a new user and get a 2FA secret + QR code
app.post('/api/register', async (req, res) => {
  const { username } = req.body;
  if (!username) return res.status(400).json({ error: 'Username required' });
  if (users.has(username)) return res.status(409).json({ error: 'User already exists' });

  const secret = authenticator.generateSecret();
  const otpauth = authenticator.keyuri(username, 'AuthDemo', secret);
  const qrCodeUrl = await QRCode.toDataURL(otpauth);

  users.set(username, { secret, verified: false });

  res.json({ secret, qrCodeUrl, otpauth });
});

// Verify 2FA code and issue a JWT
app.post('/api/verify', (req, res) => {
  const { username, token } = req.body;
  if (!username || !token) return res.status(400).json({ error: 'Username and token required' });

  const user = users.get(username);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const isValid = authenticator.check(token, user.secret);
  if (!isValid) return res.status(401).json({ error: 'Invalid 2FA code' });

  user.verified = true;

  const jwtToken = jwt.sign(
    { username, twoFactorVerified: true },
    JWT_SECRET,
    { expiresIn: '1h' }
  );

  res.json({ success: true, jwtToken });
});

// Protected route — requires valid JWT
app.get('/api/protected', (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'No token provided' });
  }

  try {
    const decoded = jwt.verify(authHeader.split(' ')[1], JWT_SECRET);
    res.json({ message: 'Access granted', user: decoded });
  } catch {
    res.status(401).json({ error: 'Invalid or expired token' });
  }
});

// Decode a JWT without verification (for demo inspection)
app.post('/api/decode-token', (req, res) => {
  const { jwtToken } = req.body;
  if (!jwtToken) return res.status(400).json({ error: 'Token required' });

  const decoded = jwt.decode(jwtToken, { complete: true });
  res.json({ decoded });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Auth demo running at http://localhost:${PORT}`);
});
