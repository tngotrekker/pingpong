// Local tools — always available
export const localTools = [
  // ── Tasks ──
  {
    name: 'create_task',
    description: 'Create a new task. Use when the user wants to add something to their to-do list.',
    input_schema: {
      type: 'object',
      properties: {
        title:       { type: 'string', description: 'Short task title' },
        description: { type: 'string', description: 'Optional details' },
        priority:    { type: 'string', enum: ['critical', 'high', 'medium', 'low'], description: 'Defaults to medium' },
        due_date:    { type: 'string', description: 'ISO-8601 date or datetime, optional' },
        tags:        { type: 'array', items: { type: 'string' }, description: 'Optional categorization tags' },
      },
      required: ['title'],
    },
  },
  {
    name: 'list_tasks',
    description: "List tasks, optionally filtered. Use for 'show my tasks', 'what's overdue', 'what should I focus on'.",
    input_schema: {
      type: 'object',
      properties: {
        status:   { type: 'string', enum: ['todo', 'in_progress', 'done', 'cancelled', 'all'] },
        priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
        tag:      { type: 'string' },
        limit:    { type: 'number', description: 'Max results, default 20' },
      },
    },
  },
  {
    name: 'update_task',
    description: "Update an existing task's title, description, priority, status, or due date.",
    input_schema: {
      type: 'object',
      properties: {
        task_id:     { type: 'number', description: 'ID of the task to update' },
        title:       { type: 'string' },
        description: { type: 'string' },
        priority:    { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
        status:      { type: 'string', enum: ['todo', 'in_progress', 'done', 'cancelled'] },
        due_date:    { type: 'string' },
      },
      required: ['task_id'],
    },
  },
  {
    name: 'delete_task',
    description: 'Permanently delete a task.',
    input_schema: {
      type: 'object',
      properties: {
        task_id: { type: 'number', description: 'ID of the task to delete' },
      },
      required: ['task_id'],
    },
  },

  // ── Notes ──
  {
    name: 'create_note',
    description: "Capture a quick note. Use when user says 'remember this', 'note that', or shares info worth saving.",
    input_schema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: 'The note content' },
        tags:    { type: 'array', items: { type: 'string' } },
      },
      required: ['content'],
    },
  },
  {
    name: 'search_notes',
    description: 'Search saved notes by keyword or tag.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search term for content' },
        tag:   { type: 'string', description: 'Filter by tag' },
        limit: { type: 'number' },
      },
    },
  },
  {
    name: 'delete_note',
    description: 'Delete a note by ID.',
    input_schema: {
      type: 'object',
      properties: {
        note_id: { type: 'number', description: 'ID of the note to delete' },
      },
      required: ['note_id'],
    },
  },

  // ── Calendar ──
  {
    name: 'create_event',
    description: 'Schedule a local calendar event.',
    input_schema: {
      type: 'object',
      properties: {
        title:       { type: 'string' },
        start_time:  { type: 'string', description: 'ISO-8601 datetime' },
        end_time:    { type: 'string', description: 'ISO-8601 datetime, optional' },
        description: { type: 'string' },
        location:    { type: 'string' },
        recurrence:  { type: 'string', enum: ['daily', 'weekly', 'monthly'] },
      },
      required: ['title', 'start_time'],
    },
  },
  {
    name: 'list_events',
    description: "List local calendar events in a date range. Use for 'what's on my calendar', 'today's schedule', 'this week'.",
    input_schema: {
      type: 'object',
      properties: {
        start_date: { type: 'string', description: 'ISO-8601 date, defaults to today' },
        end_date:   { type: 'string', description: 'ISO-8601 date, defaults to start_date' },
        limit:      { type: 'number' },
      },
    },
  },
  {
    name: 'delete_event',
    description: 'Delete a local calendar event.',
    input_schema: {
      type: 'object',
      properties: {
        event_id: { type: 'number', description: 'ID of the event to delete' },
      },
      required: ['event_id'],
    },
  },

  // ── Reminders ──
  {
    name: 'set_reminder',
    description: 'Set a one-time reminder. The bot will proactively message the user at the specified time.',
    input_schema: {
      type: 'object',
      properties: {
        message:   { type: 'string', description: 'What to remind about' },
        remind_at: { type: 'string', description: 'ISO-8601 datetime for when to send reminder' },
      },
      required: ['message', 'remind_at'],
    },
  },
  {
    name: 'list_reminders',
    description: 'List pending (unsent) reminders.',
    input_schema: {
      type: 'object',
      properties: {
        include_sent: { type: 'boolean', description: 'Include already-sent reminders' },
      },
    },
  },

  // ── Memory ──
  {
    name: 'remember_fact',
    description: "Store an important fact or preference about the user for future reference. Use proactively when user reveals preferences, habits, important names, etc.",
    input_schema: {
      type: 'object',
      properties: {
        fact: { type: 'string', description: "The fact to remember, e.g. 'User prefers meetings after 10am'" },
      },
      required: ['fact'],
    },
  },
  {
    name: 'recall_facts',
    description: 'Retrieve stored facts about the user, optionally filtered by keyword.',
    input_schema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Optional keyword to filter facts' },
      },
    },
  },
];

// Google Workspace tools — only included when Google is connected
export const googleTools = [
  // ── Gmail ──
  {
    name: 'search_gmail',
    description: "Search the user's Gmail inbox. Supports Gmail search syntax (from:, subject:, is:unread, etc).",
    input_schema: {
      type: 'object',
      properties: {
        query:      { type: 'string', description: "Gmail search query (e.g. 'from:boss@company.com is:unread')" },
        maxResults: { type: 'number', description: 'Max emails to return, default 10' },
      },
    },
  },
  {
    name: 'read_email',
    description: 'Read the full content of a specific email by its ID.',
    input_schema: {
      type: 'object',
      properties: {
        email_id: { type: 'string', description: 'Gmail message ID' },
      },
      required: ['email_id'],
    },
  },
  {
    name: 'send_email',
    description: 'Compose and send an email on behalf of the user.',
    input_schema: {
      type: 'object',
      properties: {
        to:      { type: 'string', description: 'Recipient email address' },
        subject: { type: 'string', description: 'Email subject line' },
        body:    { type: 'string', description: 'Email body text' },
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'list_email_labels',
    description: "List the user's Gmail labels/folders.",
    input_schema: {
      type: 'object',
      properties: {},
    },
  },

  // ── Google Calendar ──
  {
    name: 'list_gcal_events',
    description: "List events from the user's Google Calendar in a date range.",
    input_schema: {
      type: 'object',
      properties: {
        start_date: { type: 'string', description: 'ISO-8601 date, defaults to today' },
        end_date:   { type: 'string', description: 'ISO-8601 date, defaults to start_date' },
        maxResults: { type: 'number', description: 'Max events, default 20' },
      },
    },
  },
  {
    name: 'create_gcal_event',
    description: "Create an event on the user's Google Calendar, optionally with attendees.",
    input_schema: {
      type: 'object',
      properties: {
        title:       { type: 'string' },
        start_time:  { type: 'string', description: 'ISO-8601 datetime' },
        end_time:    { type: 'string', description: 'ISO-8601 datetime, defaults to 1 hour after start' },
        description: { type: 'string' },
        location:    { type: 'string' },
        attendees:   { type: 'array', items: { type: 'string' }, description: 'Email addresses of attendees' },
      },
      required: ['title', 'start_time'],
    },
  },
  {
    name: 'delete_gcal_event',
    description: 'Delete an event from Google Calendar.',
    input_schema: {
      type: 'object',
      properties: {
        event_id: { type: 'string', description: 'Google Calendar event ID' },
      },
      required: ['event_id'],
    },
  },

  // ── Google Drive ──
  {
    name: 'search_drive',
    description: "Search the user's Google Drive for files by name.",
    input_schema: {
      type: 'object',
      properties: {
        query:      { type: 'string', description: 'Search term for file names' },
        maxResults: { type: 'number', description: 'Max results, default 10' },
      },
    },
  },
  {
    name: 'read_drive_file',
    description: 'Read the contents of a Google Drive file (Google Docs exported as text, Sheets as CSV).',
    input_schema: {
      type: 'object',
      properties: {
        file_id: { type: 'string', description: 'Google Drive file ID' },
      },
      required: ['file_id'],
    },
  },
];

export function getToolsForUser(isGoogleConnected) {
  if (isGoogleConnected) {
    return [...localTools, ...googleTools];
  }
  return [...localTools];
}
