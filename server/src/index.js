require('dotenv').config();
const express = require('express');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const { attachUser } = require('./services/auth');
const authRouter = require('./routes/auth');
const chatsRouter = require('./routes/chats');
const pdfsRouter = require('./routes/pdfs');
const examRouter = require('./routes/exam');
const coursesRouter = require('./routes/courses');

const app = express();
app.use(cors());
app.use(express.json());
app.use(cookieParser()); // reads the login cookie (req.cookies)
app.use(attachUser); // sets req.user when the cookie is valid; never blocks a request
app.use('/api/auth', authRouter);
app.use('/api/chats', chatsRouter);
app.use('/api/pdfs', pdfsRouter);
app.use('/api/exam', examRouter);
app.use('/api', coursesRouter);

app.get('/api/health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
