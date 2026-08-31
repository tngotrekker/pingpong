import * as calendar from '../services/calendar.js';
import { listTasks } from '../services/tasks.js';
import { isGoogleConnected } from '../google/auth.js';
import { getTodayGcalEvents } from '../google/gcalendar.js';
import { getUnreadCount, searchEmails } from '../google/gmail.js';

export async function buildMorningBriefing(userId) {
  const today = new Date().toISOString().split('T')[0];
  const sections = [];

  sections.push("Good morning. Here's your briefing for today.");

  // Local calendar events
  const localEvents = calendar.listEvents(userId, { start_date: today, end_date: today });

  // Google Calendar events
  let gcalEvents = [];
  if (isGoogleConnected(userId)) {
    gcalEvents = await getTodayGcalEvents(userId);
  }

  const totalEvents = localEvents.length + gcalEvents.length;
  if (totalEvents > 0) {
    sections.push('\n*Schedule:*');
    for (const e of localEvents) {
      const time = e.start_time.includes('T') ? e.start_time.split('T')[1].substring(0, 5) : 'All day';
      sections.push(`  ${time} — ${e.title}${e.location ? ` (${e.location})` : ''}`);
    }
    for (const e of gcalEvents) {
      const time = e.start.includes('T') ? e.start.split('T')[1].substring(0, 5) : 'All day';
      const attendeeStr = e.attendees.length > 0 ? ` (with ${e.attendees.slice(0, 3).join(', ')})` : '';
      sections.push(`  ${time} — ${e.title}${attendeeStr} [Google Cal]`);
    }
  } else {
    sections.push('\n*Schedule:* Clear for today.');
  }

  // Overdue tasks
  const overdue = calendar.getOverdueTasks(userId);
  if (overdue.length > 0) {
    sections.push(`\n*Overdue (${overdue.length}):*`);
    for (const t of overdue.slice(0, 5)) {
      sections.push(`  #${t.id} [${t.priority}] ${t.title} (due: ${t.due_date})`);
    }
  }

  // Tasks due today
  const dueToday = calendar.getTasksDueOn(userId, today);
  if (dueToday.length > 0) {
    sections.push(`\n*Due today (${dueToday.length}):*`);
    for (const t of dueToday) {
      sections.push(`  #${t.id} [${t.priority}] ${t.title}`);
    }
  }

  // Pending reminders
  const reminders = calendar.listReminders(userId);
  const todayReminders = reminders.filter(r => r.remind_at.startsWith(today));
  if (todayReminders.length > 0) {
    sections.push(`\n*Reminders today (${todayReminders.length}):*`);
    for (const r of todayReminders) {
      const time = r.remind_at.includes('T') ? r.remind_at.split('T')[1].substring(0, 5) : '';
      sections.push(`  ${time} — ${r.message}`);
    }
  }

  // Email summary
  if (isGoogleConnected(userId)) {
    const unreadCount = await getUnreadCount(userId);
    if (unreadCount !== null && unreadCount > 0) {
      sections.push(`\n*Email:* ${unreadCount} unread message${unreadCount !== 1 ? 's' : ''}`);
      try {
        const recent = await searchEmails(userId, { query: 'is:unread', maxResults: 5 });
        if (recent.messages && recent.messages.length > 0) {
          for (const m of recent.messages) {
            sections.push(`  — ${m.subject} (from ${m.from.split('<')[0].trim()})`);
          }
        }
      } catch {
        // Skip email details if fetch fails
      }
    }
  }

  // Active task count
  const activeTasks = listTasks(userId, { status: 'todo' });
  const inProgress = listTasks(userId, { status: 'in_progress' });
  sections.push(`\n*Tasks:* ${activeTasks.length} pending, ${inProgress.length} in progress.`);

  return sections.join('\n');
}

export function buildDeadlineAlert(userId) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowStr = tomorrow.toISOString().split('T')[0];

  const dueTomorrow = calendar.getTasksDueOn(userId, tomorrowStr);
  if (dueTomorrow.length === 0) return null;

  const lines = [`Heads up — ${dueTomorrow.length} task${dueTomorrow.length !== 1 ? 's' : ''} due tomorrow:`];
  for (const t of dueTomorrow) {
    lines.push(`  #${t.id} [${t.priority}] ${t.title}`);
  }
  return lines.join('\n');
}
