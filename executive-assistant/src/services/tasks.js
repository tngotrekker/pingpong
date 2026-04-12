import { getDb } from '../db/connection.js';

export function createTask(userId, { title, description, priority, due_date, tags }) {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO tasks (user_id, title, description, priority, due_date, tags)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const result = stmt.run(
    userId,
    title,
    description || null,
    priority || 'medium',
    due_date || null,
    tags ? JSON.stringify(tags) : null
  );
  return { id: result.lastInsertRowid, title, priority: priority || 'medium', status: 'todo', due_date };
}

export function listTasks(userId, { status, priority, tag, limit } = {}) {
  const db = getDb();
  let query = 'SELECT * FROM tasks WHERE user_id = ?';
  const params = [userId];

  if (status && status !== 'all') {
    query += ' AND status = ?';
    params.push(status);
  }
  if (priority) {
    query += ' AND priority = ?';
    params.push(priority);
  }
  if (tag) {
    query += ' AND tags LIKE ?';
    params.push(`%"${tag}"%`);
  }

  query += ' ORDER BY CASE priority WHEN \'critical\' THEN 0 WHEN \'high\' THEN 1 WHEN \'medium\' THEN 2 WHEN \'low\' THEN 3 END, due_date ASC NULLS LAST';
  query += ` LIMIT ?`;
  params.push(limit || 20);

  const rows = db.prepare(query).all(...params);
  return rows.map(r => ({ ...r, tags: r.tags ? JSON.parse(r.tags) : [] }));
}

export function updateTask(userId, { task_id, title, description, priority, status, due_date }) {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM tasks WHERE id = ? AND user_id = ?').get(task_id, userId);
  if (!existing) return { error: `Task #${task_id} not found.` };

  const updates = {};
  if (title !== undefined) updates.title = title;
  if (description !== undefined) updates.description = description;
  if (priority !== undefined) updates.priority = priority;
  if (status !== undefined) updates.status = status;
  if (due_date !== undefined) updates.due_date = due_date;

  if (Object.keys(updates).length === 0) return { error: 'No fields to update.' };

  const setClauses = Object.keys(updates).map(k => `${k} = ?`).join(', ');
  const values = Object.values(updates);

  db.prepare(`UPDATE tasks SET ${setClauses}, updated_at = datetime('now') WHERE id = ? AND user_id = ?`)
    .run(...values, task_id, userId);

  return { id: task_id, ...updates, message: `Task #${task_id} updated.` };
}

export function deleteTask(userId, taskId) {
  const db = getDb();
  const result = db.prepare('DELETE FROM tasks WHERE id = ? AND user_id = ?').run(taskId, userId);
  if (result.changes === 0) return { error: `Task #${taskId} not found.` };
  return { message: `Task #${taskId} deleted.` };
}
