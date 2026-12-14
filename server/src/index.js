'use strict';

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
const courseGroupsRouter = require('./routes/courseGroups');

const app = express();

app.use(cors());
app.use(express.json());
app.use(cookieParser());

// Attach the logged-in user before protected routes.
app.use(attachUser);

// Existing application routes.
app.use('/api/auth', authRouter);
app.use('/api/chats', chatsRouter);
app.use('/api/pdfs', pdfsRouter);
app.use('/api/exam', examRouter);

// Course notes and course management.
app.use('/api', coursesRouter);

// Course group chat.
app.use('/api', courseGroupsRouter);

// Health check.
app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    server: 'connected',
  });
});

// General error handler.
app.use((error, req, res, next) => {
  if (res.headersSent) {
    return next(error);
  }

  console.error(
    '[server] Unexpected error:',
    error?.message || error
  );

  return res.status(error.status || 500).json({
    error:
      error.expose === true
        ? error.message
        : 'Something went wrong on the server.',
  });
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
