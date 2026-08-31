import { google } from 'googleapis';
import { getDb } from '../db/connection.js';
import config from '../config.js';
import crypto from 'crypto';

const SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/calendar',
  'https://www.googleapis.com/auth/drive.readonly',
];

// In-memory store for pending OAuth states: state -> { userId, expiresAt }
const pendingStates = new Map();

function createOAuth2Client() {
  if (!config.google.enabled) return null;
  return new google.auth.OAuth2(
    config.google.clientId,
    config.google.clientSecret,
    config.google.redirectUri
  );
}

export function generateAuthUrl(userId) {
  const oauth2Client = createOAuth2Client();
  if (!oauth2Client) return null;

  const state = crypto.randomBytes(16).toString('hex');
  pendingStates.set(state, { userId, expiresAt: Date.now() + 10 * 60 * 1000 });

  // Clean expired states
  for (const [key, val] of pendingStates) {
    if (val.expiresAt < Date.now()) pendingStates.delete(key);
  }

  return oauth2Client.generateAuthUrl({
    access_type: 'offline',
    scope: SCOPES,
    state,
    prompt: 'consent',
  });
}

export function getPendingState(state) {
  const entry = pendingStates.get(state);
  if (!entry || entry.expiresAt < Date.now()) {
    pendingStates.delete(state);
    return null;
  }
  pendingStates.delete(state);
  return entry;
}

export async function exchangeCodeForTokens(code) {
  const oauth2Client = createOAuth2Client();
  const { tokens } = await oauth2Client.getToken(code);
  return tokens;
}

export function storeRefreshToken(userId, refreshToken, scopes) {
  const db = getDb();
  db.prepare(`
    INSERT INTO google_tokens (user_id, refresh_token, scopes)
    VALUES (?, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET refresh_token = excluded.refresh_token, scopes = excluded.scopes, connected_at = datetime('now')
  `).run(userId, refreshToken, scopes || SCOPES.join(' '));
}

export function getRefreshToken(userId) {
  const db = getDb();
  const row = db.prepare('SELECT refresh_token FROM google_tokens WHERE user_id = ?').get(userId);
  return row ? row.refresh_token : null;
}

export function isGoogleConnected(userId) {
  return !!getRefreshToken(userId);
}

export function getAuthenticatedClient(userId) {
  const refreshToken = getRefreshToken(userId);
  if (!refreshToken) return null;

  const oauth2Client = createOAuth2Client();
  if (!oauth2Client) return null;

  oauth2Client.setCredentials({ refresh_token: refreshToken });
  return oauth2Client;
}

export function disconnectGoogle(userId) {
  const db = getDb();
  const result = db.prepare('DELETE FROM google_tokens WHERE user_id = ?').run(userId);
  return result.changes > 0;
}

export function isGoogleEnabled() {
  return config.google.enabled;
}
