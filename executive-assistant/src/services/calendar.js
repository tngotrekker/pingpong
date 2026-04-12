import { getDb } from '../db/connection.js';

export function createEvent(userId, { title, start_time, end_time, description, location, recurrence }) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO events (user_id, title, start_time, end_time, description, location, recurrence)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(userId, title, start_time, end_time || null, description || null, location || null, recurrence || null);
  return { id: result.lastInsertRowid, title, start_time, end_time, message: 'Event created.' };
}

export function listEvents(userId, { start_date, end_date, limit } = {}) {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];
  const start = start_date || today;
  const end = end_date || start;

  const rows = db.prepare(`
    SELECT * FROM events
    WHERE user_id = ? AND date(start_time) >= date(?) AND date(start_time) <= date(?)
    ORDER BY start_time ASC
    LIMIT ?
  `).all(userId, start, end, limit || 50);

  return rows;
}

export function deleteEvent(userId, eventId) {
  const db = getDb();
  const result = db.prepare('DELETE FROM events WHERE id = ? AND user_id = ?').run(eventId, userId);
  if (result.changes === 0) return { error: `Event #${eventId} not found.` };
  return { message: `Event #${eventId} deleted.` };
}

export function setReminder(userId, { message, remind_at }) {
  const db = getDb();
  const stmt = db.prepare('INSERT INTO reminders (user_id, message, remind_at) VALUES (?, ?, ?)');
  const result = stmt.run(userId, message, remind_at);
  return { id: result.lastInsertRowid, message, remind_at, reminder_message: 'Reminder set.' };
}

export function listReminders(userId, { include_sent } = {}) {
  const db = getDb();
  let sql = 'SELECT * FROM reminders WHERE user_id = ?';
  const params = [userId];

  if (!include_sent) {
    sql += ' AND sent = 0';
  }
  sql += ' ORDER BY remind_at ASC';

  return db.prepare(sql).all(...params);
}

export function getPendingReminders() {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM reminders WHERE sent = 0 AND remind_at <= datetime('now')
  `).all();
}

export function markReminderSent(reminderId) {
  const db = getDb();
  db.prepare('UPDATE reminders SET sent = 1 WHERE id = ?').run(reminderId);
}

export function getOverdueTasks(userId) {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];
  return db.prepare(`
    SELECT * FROM tasks
    WHERE user_id = ? AND status IN ('todo', 'in_progress') AND due_date < ?
    ORDER BY due_date ASC
  `).all(userId, today);
}

export function getTasksDueOn(userId, date) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM tasks
    WHERE user_id = ? AND status IN ('todo', 'in_progress') AND date(due_date) = date(?)
    ORDER BY CASE priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 WHEN 'low' THEN 3 END
  `).all(userId, date);
}
