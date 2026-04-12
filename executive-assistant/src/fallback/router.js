import { handleFallback } from './handlers.js';

const routes = [
  { pattern: /^\/start$/i, intent: 'start' },
  { pattern: /^\/help$/i, intent: 'help' },
  { pattern: /(?:add|new|create)\s+task[:\s]+(.+)/i, intent: 'create_task', extract: 1 },
  { pattern: /(?:list|show|my)\s+tasks?/i, intent: 'list_tasks' },
  { pattern: /(?:complete|done|finish).*?#?(\d+)/i, intent: 'complete_task', extract: 1 },
  { pattern: /(?:delete|remove)\s+task.*?#?(\d+)/i, intent: 'delete_task', extract: 1 },
  { pattern: /(?:note|remember)[:\s]+(.+)/i, intent: 'create_note', extract: 1 },
  { pattern: /(?:search|find)\s+notes?\s+(.+)/i, intent: 'search_notes', extract: 1 },
  { pattern: /(?:my\s+notes|list\s+notes|show\s+notes)/i, intent: 'list_notes' },
  { pattern: /(?:schedule|calendar|today|what'?s\s+on)/i, intent: 'list_events' },
  { pattern: /(?:remind\s+me)\s+(.+)\s+at\s+(.+)/i, intent: 'set_reminder', extract: [1, 2] },
  { pattern: /(?:my\s+reminders|list\s+reminders|pending\s+reminders)/i, intent: 'list_reminders' },
];

export async function routeFallback(userId, message) {
  for (const route of routes) {
    const match = message.match(route.pattern);
    if (match) {
      let extracted = null;
      if (Array.isArray(route.extract)) {
        extracted = route.extract.map(i => match[i]);
      } else if (route.extract) {
        extracted = match[route.extract];
      }
      return handleFallback(route.intent, userId, extracted);
    }
  }

  // Default response
  return "[Offline Mode] I'm running without AI right now, so I need structured commands.\n\n" +
    "Try:\n" +
    "- `add task: <description>`\n" +
    "- `list tasks`\n" +
    "- `complete task #<id>`\n" +
    "- `note: <something to remember>`\n" +
    "- `search notes <keyword>`\n" +
    "- `today's schedule`\n" +
    "- `remind me <what> at <time>`\n" +
    "- `my reminders`";
}
