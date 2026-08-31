import 'dotenv/config';

function requiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`Missing required environment variable: ${name}`);
    process.exit(1);
  }
  return value;
}

const config = Object.freeze({
  telegramToken: requiredEnv('TELEGRAM_BOT_TOKEN'),
  anthropicKey: process.env.ANTHROPIC_API_KEY || null,
  authorizedUsers: requiredEnv('AUTHORIZED_USERS').split(',').map(s => s.trim()),
  claudeModel: process.env.CLAUDE_MODEL || 'claude-sonnet-4-20250514',
  timezone: process.env.TIMEZONE || 'America/New_York',
  dbPath: process.env.DB_PATH || './data/assistant.db',
  briefingHour: parseInt(process.env.BRIEFING_HOUR || '8', 10),
  maxHistory: parseInt(process.env.MAX_HISTORY || '30', 10),
  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || null,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || null,
    redirectUri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback',
    serverPort: parseInt(process.env.OAUTH_SERVER_PORT || '3000', 10),
    get enabled() {
      return !!(this.clientId && this.clientSecret);
    },
  },
});

export default config;
