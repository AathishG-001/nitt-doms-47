// firebase-node-auth/server.js
import express, { json } from 'express';
import cors from 'cors';

const app = express(); // ✅ This line creates the app
app.use(json());
app.use(cors());

// ✅ Sample login route
app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  // Temporary simple check (replace with Firebase Auth later)
  if (email === 'admin@example.com' && password === '123456') {
    return res.json({ success: true, message: 'Login successful' });
  } else {
    return res.status(401).json({ success: false, message: 'Invalid credentials' });
  }
});

// ✅ Start the server
const PORT = 5000;
app.listen(PORT, () => {
  console.log(`Auth server running on http://localhost:${PORT}`);
});
