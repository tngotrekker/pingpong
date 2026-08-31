import * as tasks from '../services/tasks.js';
import * as notes from '../services/notes.js';
import * as calendar from '../services/calendar.js';

export function handleFallback(intent, userId, extracted) {
  switch (intent) {
    case 'create_task': {
      const result = tasks.createTask(userId, { title: extracted });
      return `[Offline] Task created: "${result.title}" (#${result.id}, ${result.priority} priority)`;
    }

    case 'list_tasks': {
      const items = tasks.listTasks(userId, { status: 'todo' });
      if (items.length === 0) return '[Offline] No pending tasks.';
      const lines = items.map(t => {
        const due = t.due_date ? ` (due: ${t.due_date})` : '';
        return `#${t.id} [${t.priority}] ${t.title}${due}`;
      });
      return `[Offline] Your tasks:\n${lines.join('\n')}`;
    }

    case 'complete_task': {
      const id = parseInt(extracted, 10);
      const result = tasks.updateTask(userId, { task_id: id, status: 'done' });
      if (result.error) return `[Offline] ${result.error}`;
      return `[Offline] Task #${id} marked as done.`;
    }

    case 'delete_task': {
      const id = parseInt(extracted, 10);
      const result = tasks.deleteTask(userId, id);
      if (result.error) return `[Offline] ${result.error}`;
      return `[Offline] ${result.message}`;
    }

    case 'create_note': {
      const result = notes.createNote(userId, { content: extracted });
      return `[Offline] Note saved (#${result.id}).`;
    }

    case 'search_notes': {
      const results = notes.searchNotes(userId, { query: extracted });
      if (results.length === 0) return `[Offline] No notes matching "${extracted}".`;
      const lines = results.map(n => `#${n.id}: ${n.content.substring(0, 80)}${n.content.length > 80 ? '...' : ''}`);
      return `[Offline] Found ${results.length} note(s):\n${lines.join('\n')}`;
    }

    case 'list_notes': {
      const results = notes.searchNotes(userId, {});
      if (results.length === 0) return '[Offline] No notes saved yet.';
      const lines = results.map(n => `#${n.id}: ${n.content.substring(0, 80)}${n.content.length > 80 ? '...' : ''}`);
      return `[Offline] Your notes:\n${lines.join('\n')}`;
    }

    case 'list_events': {
      const today = new Date().toISOString().split('T')[0];
      const events = calendar.listEvents(userId, { start_date: today, end_date: today });
      if (events.length === 0) return "[Offline] Nothing on the calendar for today.";
      const lines = events.map(e => {
        const time = e.start_time.includes('T') ? e.start_time.split('T')[1].substring(0, 5) : 'all day';
        return `${time} — ${e.title}${e.location ? ` (${e.location})` : ''}`;
      });
      return `[Offline] Today's schedule:\n${lines.join('\n')}`;
    }

    case 'set_reminder': {
      if (!Array.isArray(extracted) || extracted.length < 2) {
        return '[Offline] Use format: remind me <what> at <time>';
      }
      const [what, when] = extracted;
      // Try to parse the time
      const parsed = parseSimpleTime(when);
      if (!parsed) {
        return `[Offline] Couldn't parse time "${when}". Try ISO format like "2025-01-15T14:00:00".`;
      }
      const result = calendar.setReminder(userId, { message: what, remind_at: parsed });
      return `[Offline] Reminder set: "${what}" at ${parsed}`;
    }

    case 'list_reminders': {
      const reminders = calendar.listReminders(userId);
      if (reminders.length === 0) return '[Offline] No pending reminders.';
      const lines = reminders.map(r => `#${r.id}: "${r.message}" — ${r.remind_at}`);
      return `[Offline] Pending reminders:\n${lines.join('\n')}`;
    }

    default:
      return '[Offline] Command not recognized.';
  }
}

function parseSimpleTime(timeStr) {
  const trimmed = timeStr.trim();
  // If already ISO format, return as-is
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed;

  // Try to parse "3pm", "3:30pm", "15:00" as today's time
  const timeMatch = trimmed.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i);
  if (timeMatch) {
    let hours = parseInt(timeMatch[1], 10);
    const minutes = parseInt(timeMatch[2] || '0', 10);
    const period = (timeMatch[3] || '').toLowerCase();

    if (period === 'pm' && hours < 12) hours += 12;
    if (period === 'am' && hours === 12) hours = 0;

    const today = new Date();
    today.setHours(hours, minutes, 0, 0);
    return today.toISOString();
  }

  return null;
}
