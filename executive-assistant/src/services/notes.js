import { getDb } from '../db/connection.js';

export function createNote(userId, { content, tags }) {
  const db = getDb();
  const stmt = db.prepare('INSERT INTO notes (user_id, content, tags) VALUES (?, ?, ?)');
  const result = stmt.run(userId, content, tags ? JSON.stringify(tags) : null);
  return { id: result.lastInsertRowid, content, tags: tags || [], message: 'Note saved.' };
}

export function searchNotes(userId, { query, tag, limit } = {}) {
  const db = getDb();
  let sql = 'SELECT * FROM notes WHERE user_id = ?';
  const params = [userId];

  if (query) {
    sql += ' AND content LIKE ?';
    params.push(`%${query}%`);
  }
  if (tag) {
    sql += ' AND tags LIKE ?';
    params.push(`%"${tag}"%`);
  }

  sql += ' ORDER BY created_at DESC LIMIT ?';
  params.push(limit || 20);

  const rows = db.prepare(sql).all(...params);
  return rows.map(r => ({ ...r, tags: r.tags ? JSON.parse(r.tags) : [] }));
}

export function deleteNote(userId, noteId) {
  const db = getDb();
  const result = db.prepare('DELETE FROM notes WHERE id = ? AND user_id = ?').run(noteId, userId);
  if (result.changes === 0) return { error: `Note #${noteId} not found.` };
  return { message: `Note #${noteId} deleted.` };
}
