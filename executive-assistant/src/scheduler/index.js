import cron from 'node-cron';
import config from '../config.js';
import { getPendingReminders, markReminderSent } from '../services/calendar.js';
import { buildMorningBriefing, buildDeadlineAlert } from './briefing.js';

let jobs = [];

export function startScheduler(bot) {
  // Job 1: Morning Briefing
  const briefingCron = `0 ${config.briefingHour} * * *`;
  jobs.push(cron.schedule(briefingCron, async () => {
    console.log('[Scheduler] Running morning briefing...');
    for (const userId of config.authorizedUsers) {
      try {
        const briefing = await buildMorningBriefing(userId);
        await bot.api.sendMessage(userId, briefing, { parse_mode: 'Markdown' }).catch(() => {
          bot.api.sendMessage(userId, briefing);
        });
      } catch (err) {
        console.error(`[Scheduler] Briefing failed for ${userId}:`, err.message);
      }
    }
  }, { timezone: config.timezone }));

  // Job 2: Reminder Check (every minute)
  jobs.push(cron.schedule('* * * * *', async () => {
    const pending = getPendingReminders();
    for (const reminder of pending) {
      try {
        const message = `Reminder: ${reminder.message}`;
        await bot.api.sendMessage(reminder.user_id, message);
        markReminderSent(reminder.id);
        console.log(`[Scheduler] Sent reminder #${reminder.id} to ${reminder.user_id}`);
      } catch (err) {
        console.error(`[Scheduler] Reminder #${reminder.id} failed:`, err.message);
      }
    }
  }));

  // Job 3: Deadline Alert (6 PM daily)
  jobs.push(cron.schedule('0 18 * * *', async () => {
    console.log('[Scheduler] Running deadline alerts...');
    for (const userId of config.authorizedUsers) {
      try {
        const alert = buildDeadlineAlert(userId);
        if (alert) {
          await bot.api.sendMessage(userId, alert);
        }
      } catch (err) {
        console.error(`[Scheduler] Deadline alert failed for ${userId}:`, err.message);
      }
    }
  }, { timezone: config.timezone }));

  console.log(`[Scheduler] Started 3 jobs (briefing at ${config.briefingHour}:00, reminders every min, deadline alerts at 18:00).`);
}

export function stopScheduler() {
  for (const job of jobs) {
    job.stop();
  }
  jobs = [];
}
