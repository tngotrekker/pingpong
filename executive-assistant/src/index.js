import { runMigrations } from './db/migrations.js';
import bot from './bot.js';
import { startScheduler, stopScheduler } from './scheduler/index.js';
import { startAuthServer, stopAuthServer } from './auth-server.js';
import { closeDb } from './db/connection.js';

console.log('[Pepper] Starting executive assistant...');

// 1. Initialize database
runMigrations();

// 2. Start OAuth callback server (if Google is configured)
startAuthServer(bot);

// 3. Start scheduler (morning briefings, reminders, deadline alerts)
startScheduler(bot);

// 4. Start Telegram bot
bot.start({
  onStart: (info) => {
    console.log(`[Pepper] Bot @${info.username} is running.`);
  },
});

// Graceful shutdown
function shutdown() {
  console.log('\n[Pepper] Shutting down...');
  stopScheduler();
  stopAuthServer();
  bot.stop();
  closeDb();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
