import * as tasks from '../services/tasks.js';
import * as notes from '../services/notes.js';
import * as calendar from '../services/calendar.js';
import * as memory from '../services/memory.js';
import * as gmail from '../google/gmail.js';
import * as gcalendar from '../google/gcalendar.js';
import * as drive from '../google/drive.js';

const handlers = {
  // Tasks
  create_task:   (input, userId) => tasks.createTask(userId, input),
  list_tasks:    (input, userId) => tasks.listTasks(userId, input),
  update_task:   (input, userId) => tasks.updateTask(userId, input),
  delete_task:   (input, userId) => tasks.deleteTask(userId, input.task_id),

  // Notes
  create_note:   (input, userId) => notes.createNote(userId, input),
  search_notes:  (input, userId) => notes.searchNotes(userId, input),
  delete_note:   (input, userId) => notes.deleteNote(userId, input.note_id),

  // Calendar
  create_event:  (input, userId) => calendar.createEvent(userId, input),
  list_events:   (input, userId) => calendar.listEvents(userId, input),
  delete_event:  (input, userId) => calendar.deleteEvent(userId, input.event_id),

  // Reminders
  set_reminder:    (input, userId) => calendar.setReminder(userId, input),
  list_reminders:  (input, userId) => calendar.listReminders(userId, input),

  // Memory
  remember_fact: (input, userId) => memory.rememberFact(userId, input.fact),
  recall_facts:  (input, userId) => memory.recallFacts(userId, input.query),

  // Google Gmail
  search_gmail:      (input, userId) => gmail.searchEmails(userId, input),
  read_email:        (input, userId) => gmail.readEmail(userId, input),
  send_email:        (input, userId) => gmail.sendEmail(userId, input),
  list_email_labels: (_input, userId) => gmail.listLabels(userId),

  // Google Calendar
  list_gcal_events:   (input, userId) => gcalendar.listGcalEvents(userId, input),
  create_gcal_event:  (input, userId) => gcalendar.createGcalEvent(userId, input),
  delete_gcal_event:  (input, userId) => gcalendar.deleteGcalEvent(userId, input),

  // Google Drive
  search_drive:     (input, userId) => drive.searchDrive(userId, input),
  read_drive_file:  (input, userId) => drive.readDriveFile(userId, input),
};

export async function executeTool(name, input, userId) {
  const handler = handlers[name];
  if (!handler) {
    return { error: `Unknown tool: ${name}` };
  }
  return handler(input, userId);
}
