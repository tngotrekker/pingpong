import { google } from 'googleapis';
import { getAuthenticatedClient } from './auth.js';

function getDriveClient(userId) {
  const auth = getAuthenticatedClient(userId);
  if (!auth) return null;
  return google.drive({ version: 'v3', auth });
}

export async function searchDrive(userId, { query, maxResults }) {
  const drive = getDriveClient(userId);
  if (!drive) return { error: 'Google not connected. Use /connect to link your account.' };

  const q = query ? `name contains '${query.replace(/'/g, "\\'")}'` : '';

  const res = await drive.files.list({
    q: q || undefined,
    pageSize: maxResults || 10,
    fields: 'files(id, name, mimeType, modifiedTime, webViewLink, size)',
    orderBy: 'modifiedTime desc',
  });

  return {
    files: (res.data.files || []).map(f => ({
      id: f.id,
      name: f.name,
      type: f.mimeType,
      modified: f.modifiedTime,
      link: f.webViewLink,
      size: f.size ? `${Math.round(parseInt(f.size) / 1024)}KB` : null,
    })),
  };
}

export async function readDriveFile(userId, { file_id }) {
  const drive = getDriveClient(userId);
  if (!drive) return { error: 'Google not connected.' };

  const meta = await drive.files.get({
    fileId: file_id,
    fields: 'id, name, mimeType, modifiedTime, webViewLink',
  });

  const file = meta.data;
  let content = null;

  // For Google Docs/Sheets/Slides, export as plain text
  if (file.mimeType === 'application/vnd.google-apps.document') {
    const res = await drive.files.export({ fileId: file_id, mimeType: 'text/plain' });
    content = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  } else if (file.mimeType === 'application/vnd.google-apps.spreadsheet') {
    const res = await drive.files.export({ fileId: file_id, mimeType: 'text/csv' });
    content = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  } else if (file.mimeType.startsWith('text/') || file.mimeType === 'application/json') {
    const res = await drive.files.get({ fileId: file_id, alt: 'media' });
    content = typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
  } else {
    content = `[Binary file — cannot display inline. View at: ${file.webViewLink}]`;
  }

  // Truncate very long content
  if (content && content.length > 5000) {
    content = content.substring(0, 5000) + '\n... [truncated]';
  }

  return {
    id: file.id,
    name: file.name,
    type: file.mimeType,
    modified: file.modifiedTime,
    link: file.webViewLink,
    content,
  };
}
