require('dotenv').config();
const app = require('./app');
const { testDbConnection } = require('./config/database');
const { startMessages } = require('./modules/messages/services/sender.service');

const PORT = process.env.PORT;

const start = async () => {
  try {
    await testDbConnection();

    const server = app.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
    // big uploads (course PDFs up to 200 MB) on a slow line: allow 30 minutes per request
    server.requestTimeout = 30 * 60 * 1000;
    // emails to parents and staff, morning reminders (modules/messages)
    startMessages();
  } catch (err) {
    console.error('Failed to start:', err);
    process.exit(1);
  }
};

start();
