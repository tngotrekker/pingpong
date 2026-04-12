import { Bot } from 'grammy';
import config from './config.js';
import { converse, isClaudeAvailable } from './claude/client.js';
import { storeMessage, getRecentMessages } from './services/memory.js';
import { routeFallback } from './fallback/router.js';
import { generateAuthUrl, disconnectGoogle, isGoogleConnected, isGoogleEnabled } from './google/auth.js';

const bot = new Bot(config.telegramToken);

// Auth middleware — only allow authorized users
bot.use(async (ctx, next) => {
  const userId = String(ctx.from?.id);
  if (!config.authorizedUsers.includes(userId)) {
    return; // Silently ignore unauthorized users
  }
  await next();
});

// /start command
bot.command('start', async (ctx) => {
  const name = ctx.from.first_name || 'boss';
  let greeting = `Hello, ${name}. I'm Pepper — your executive assistant.\n\n`;
  greeting += "Here's what I can help with:\n";
  greeting += "- Task management (create, track, prioritize)\n";
  greeting += "- Notes & memory (I'll remember what matters)\n";
  greeting += "- Calendar & scheduling\n";
  greeting += "- Reminders (I'll nudge you at the right time)\n";

  if (isGoogleEnabled()) {
    greeting += "- Gmail, Google Calendar & Drive (/connect to link)\n";
  }

  greeting += "\nJust talk to me naturally. I'll figure out what you need.";

  if (!isClaudeAvailable()) {
    greeting += "\n\n_Running in offline mode — I can manage tasks, notes, and calendar with structured commands._";
  }

  await ctx.reply(greeting, { parse_mode: 'Markdown' });
});

// /connect — link Google account
bot.command('connect', async (ctx) => {
  if (!isGoogleEnabled()) {
    await ctx.reply("Google integration isn't configured. The admin needs to set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in the environment.");
    return;
  }

  const userId = String(ctx.from.id);
  if (isGoogleConnected(userId)) {
    await ctx.reply("Your Google account is already connected. Use /disconnect to unlink and reconnect.");
    return;
  }

  const authUrl = generateAuthUrl(userId);
  if (!authUrl) {
    await ctx.reply("Couldn't generate authorization link. Check the Google configuration.");
    return;
  }

  await ctx.reply(
    "Click the link below to connect your Google account:\n\n" +
    `[Authorize Google Access](${authUrl})\n\n` +
    "You'll be asked to grant access to Gmail, Calendar, and Drive.",
    { parse_mode: 'Markdown' }
  );
});

// /disconnect — unlink Google account
bot.command('disconnect', async (ctx) => {
  const userId = String(ctx.from.id);
  if (disconnectGoogle(userId)) {
    await ctx.reply("Google account disconnected. Your stored tokens have been removed.");
  } else {
    await ctx.reply("No Google account is connected.");
  }
});

// /help command
bot.command('help', async (ctx) => {
  let help = "*Available Commands*\n\n";
  help += "/start — Welcome message\n";
  help += "/help — This help text\n";

  if (isGoogleEnabled()) {
    help += "/connect — Link your Google account\n";
    help += "/disconnect — Unlink your Google account\n";
  }

  help += "\n*What I can do:*\n";
  help += "- Create, list, update, and complete tasks\n";
  help += "- Take notes and search them later\n";
  help += "- Schedule events and set reminders\n";
  help += "- Remember your preferences and important info\n";

  if (isGoogleEnabled()) {
    help += "- Search and read your Gmail\n";
    help += "- View and create Google Calendar events\n";
    help += "- Search your Google Drive files\n";
  }

  help += "\nJust chat naturally — no special syntax needed.";

  if (!isClaudeAvailable()) {
    help += "\n\n_Offline mode active. Use structured commands like:_\n";
    help += "`add task: Buy groceries`\n";
    help += "`list tasks`\n";
    help += "`note: Meeting moved to Thursday`\n";
    help += "`today's schedule`";
  }

  await ctx.reply(help, { parse_mode: 'Markdown' });
});

// Main message handler
bot.on('message:text', async (ctx) => {
  const userId = String(ctx.from.id);
  const userMessage = ctx.message.text;

  // Store user message
  storeMessage(userId, 'user', userMessage);

  // Show typing indicator
  await ctx.replyWithChatAction('typing');

  let response;

  if (isClaudeAvailable()) {
    // Build messages array for Claude
    const history = getRecentMessages(userId);
    const messages = history.map(m => ({
      role: m.role,
      content: m.content,
    }));

    // Claude conversation
    response = await converse(userId, messages);
  }

  // If Claude is unavailable or returned null, use fallback
  if (!response) {
    response = await routeFallback(userId, userMessage);
  }

  // Store assistant response
  storeMessage(userId, 'assistant', response);

  // Split long messages (Telegram limit is 4096 chars)
  if (response.length > 4000) {
    const chunks = splitMessage(response, 4000);
    for (const chunk of chunks) {
      await ctx.reply(chunk, { parse_mode: 'Markdown' }).catch(() => {
        // If markdown parsing fails, send as plain text
        ctx.reply(chunk);
      });
    }
  } else {
    await ctx.reply(response, { parse_mode: 'Markdown' }).catch(() => {
      ctx.reply(response);
    });
  }
});

function splitMessage(text, maxLen) {
  const chunks = [];
  let remaining = text;
  while (remaining.length > 0) {
    if (remaining.length <= maxLen) {
      chunks.push(remaining);
      break;
    }
    // Try to split at last newline within limit
    let splitAt = remaining.lastIndexOf('\n', maxLen);
    if (splitAt === -1 || splitAt < maxLen / 2) {
      splitAt = maxLen;
    }
    chunks.push(remaining.substring(0, splitAt));
    remaining = remaining.substring(splitAt).trimStart();
  }
  return chunks;
}

export default bot;
