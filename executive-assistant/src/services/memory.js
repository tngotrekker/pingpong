import { getDb } from '../db/connection.js';
import config from '../config.js';

export function storeMessage(userId, role, content) {
  const db = getDb();
  db.prepare('INSERT INTO conversations (user_id, role, content) VALUES (?, ?, ?)')
    .run(userId, role, content);
}

export function getRecentMessages(userId) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT role, content FROM conversations
    WHERE user_id = ?
    ORDER BY created_at DESC
    LIMIT ?
  `).all(userId, config.maxHistory);

  return rows.reverse();
}

export function rememberFact(userId, fact) {
  const db = getDb();
  const existing = db.prepare(
    'SELECT id FROM user_facts WHERE user_id = ? AND fact = ?'
  ).get(userId, fact);
  if (existing) return { message: 'Already remembered.', fact };

  db.prepare('INSERT INTO user_facts (user_id, fact) VALUES (?, ?)').run(userId, fact);
  return { message: 'Noted and remembered.', fact };
}

export function recallFacts(userId, query) {
  const db = getDb();
  let sql = 'SELECT * FROM user_facts WHERE user_id = ?';
  const params = [userId];

  if (query) {
    sql += ' AND fact LIKE ?';
    params.push(`%${query}%`);
  }
  sql += ' ORDER BY created_at DESC LIMIT 50';

  return db.prepare(sql).all(...params);
}

export function getAllFacts(userId) {
  const db = getDb();
  return db.prepare(
    'SELECT fact FROM user_facts WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
  ).all(userId).map(r => r.fact);
}
