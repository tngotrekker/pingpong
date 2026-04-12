import express from 'express';
import config from './config.js';
import { getPendingState, exchangeCodeForTokens, storeRefreshToken } from './google/auth.js';

let server = null;
let botInstance = null;

export function startAuthServer(bot) {
  if (!config.google.enabled) {
    console.log('[Auth] Google credentials not configured. OAuth server not started.');
    return;
  }

  botInstance = bot;
  const app = express();

  app.get('/auth/google/callback', async (req, res) => {
    const { code, state, error } = req.query;

    if (error) {
      res.status(400).send('Authorization denied. You can close this tab and try again in Telegram.');
      return;
    }

    if (!code || !state) {
      res.status(400).send('Missing authorization parameters. Please try /connect again in Telegram.');
      return;
    }

    const pending = getPendingState(state);
    if (!pending) {
      res.status(400).send('Authorization link expired or invalid. Please try /connect again in Telegram.');
      return;
    }

    try {
      const tokens = await exchangeCodeForTokens(code);
      if (!tokens.refresh_token) {
        res.status(500).send('No refresh token received. Please revoke app access in Google Account settings and try /connect again.');
        return;
      }

      storeRefreshToken(pending.userId, tokens.refresh_token);

      res.send(`
        <html><body style="font-family: -apple-system, sans-serif; text-align: center; padding: 60px;">
          <h2>Google Connected Successfully</h2>
          <p>You can close this tab and return to Telegram.</p>
        </body></html>
      `);

      // Notify user via Telegram
      if (botInstance) {
        await botInstance.api.sendMessage(
          pending.userId,
          "Google Workspace connected. I now have access to your Gmail, Calendar, and Drive. How can I help?"
        );
      }
    } catch (err) {
      console.error('[Auth] Token exchange failed:', err.message);
      res.status(500).send('Authorization failed. Please try /connect again in Telegram.');
    }
  });

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));

  server = app.listen(config.google.serverPort, () => {
    console.log(`[Auth] OAuth callback server running on port ${config.google.serverPort}`);
  });
}

export function stopAuthServer() {
  if (server) {
    server.close();
    server = null;
  }
}
