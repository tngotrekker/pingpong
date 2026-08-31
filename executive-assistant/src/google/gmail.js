import { google } from 'googleapis';
import { getAuthenticatedClient } from './auth.js';

function getGmailClient(userId) {
  const auth = getAuthenticatedClient(userId);
  if (!auth) return null;
  return google.gmail({ version: 'v1', auth });
}

export async function searchEmails(userId, { query, maxResults }) {
  const gmail = getGmailClient(userId);
  if (!gmail) return { error: 'Google not connected. Use /connect to link your account.' };

  const res = await gmail.users.messages.list({
    userId: 'me',
    q: query || '',
    maxResults: maxResults || 10,
  });

  if (!res.data.messages || res.data.messages.length === 0) {
    return { messages: [], total: 0 };
  }

  const messages = await Promise.all(
    res.data.messages.map(async (msg) => {
      const full = await gmail.users.messages.get({
        userId: 'me',
        id: msg.id,
        format: 'metadata',
        metadataHeaders: ['Subject', 'From', 'Date', 'To'],
      });
      const headers = full.data.payload.headers;
      const getHeader = (name) => headers.find(h => h.name === name)?.value || '';
      return {
        id: msg.id,
        subject: getHeader('Subject'),
        from: getHeader('From'),
        to: getHeader('To'),
        date: getHeader('Date'),
        snippet: full.data.snippet,
      };
    })
  );

  return { messages, total: res.data.resultSizeEstimate || messages.length };
}

export async function readEmail(userId, { email_id }) {
  const gmail = getGmailClient(userId);
  if (!gmail) return { error: 'Google not connected.' };

  const res = await gmail.users.messages.get({
    userId: 'me',
    id: email_id,
    format: 'full',
  });

  const headers = res.data.payload.headers;
  const getHeader = (name) => headers.find(h => h.name === name)?.value || '';

  let body = '';
  if (res.data.payload.parts) {
    const textPart = res.data.payload.parts.find(p => p.mimeType === 'text/plain');
    if (textPart && textPart.body.data) {
      body = Buffer.from(textPart.body.data, 'base64').toString('utf-8');
    }
  } else if (res.data.payload.body && res.data.payload.body.data) {
    body = Buffer.from(res.data.payload.body.data, 'base64').toString('utf-8');
  }

  // Truncate very long emails
  if (body.length > 3000) body = body.substring(0, 3000) + '\n... [truncated]';

  return {
    id: email_id,
    subject: getHeader('Subject'),
    from: getHeader('From'),
    to: getHeader('To'),
    date: getHeader('Date'),
    body,
  };
}

export async function sendEmail(userId, { to, subject, body }) {
  const gmail = getGmailClient(userId);
  if (!gmail) return { error: 'Google not connected.' };

  const message = [
    `To: ${to}`,
    `Subject: ${subject}`,
    'Content-Type: text/plain; charset=utf-8',
    '',
    body,
  ].join('\n');

  const encoded = Buffer.from(message).toString('base64url');

  const res = await gmail.users.messages.send({
    userId: 'me',
    requestBody: { raw: encoded },
  });

  return { id: res.data.id, message: `Email sent to ${to}.` };
}

export async function listLabels(userId) {
  const gmail = getGmailClient(userId);
  if (!gmail) return { error: 'Google not connected.' };

  const res = await gmail.users.labels.list({ userId: 'me' });
  return { labels: res.data.labels.map(l => ({ id: l.id, name: l.name, type: l.type })) };
}

export async function getUnreadCount(userId) {
  const gmail = getGmailClient(userId);
  if (!gmail) return null;

  try {
    const res = await gmail.users.messages.list({
      userId: 'me',
      q: 'is:unread',
      maxResults: 1,
    });
    return res.data.resultSizeEstimate || 0;
  } catch {
    return null;
  }
}
