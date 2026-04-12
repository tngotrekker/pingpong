import { google } from 'googleapis';
import { getAuthenticatedClient } from './auth.js';

function getCalendarClient(userId) {
  const auth = getAuthenticatedClient(userId);
  if (!auth) return null;
  return google.calendar({ version: 'v3', auth });
}

export async function listGcalEvents(userId, { start_date, end_date, maxResults }) {
  const cal = getCalendarClient(userId);
  if (!cal) return { error: 'Google not connected. Use /connect to link your account.' };

  const today = new Date().toISOString().split('T')[0];
  const timeMin = new Date(start_date || today);
  timeMin.setHours(0, 0, 0, 0);
  const timeMax = new Date(end_date || start_date || today);
  timeMax.setHours(23, 59, 59, 999);

  const res = await cal.events.list({
    calendarId: 'primary',
    timeMin: timeMin.toISOString(),
    timeMax: timeMax.toISOString(),
    maxResults: maxResults || 20,
    singleEvents: true,
    orderBy: 'startTime',
  });

  return {
    events: (res.data.items || []).map(e => ({
      id: e.id,
      title: e.summary || '(No title)',
      start: e.start.dateTime || e.start.date,
      end: e.end.dateTime || e.end.date,
      location: e.location || null,
      description: e.description || null,
      attendees: (e.attendees || []).map(a => a.email),
    })),
  };
}

export async function createGcalEvent(userId, { title, start_time, end_time, description, location, attendees }) {
  const cal = getCalendarClient(userId);
  if (!cal) return { error: 'Google not connected.' };

  const event = {
    summary: title,
    description: description || undefined,
    location: location || undefined,
    start: { dateTime: start_time, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
    end: { dateTime: end_time || new Date(new Date(start_time).getTime() + 60 * 60 * 1000).toISOString(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
  };

  if (attendees && attendees.length > 0) {
    event.attendees = attendees.map(email => ({ email }));
  }

  const res = await cal.events.insert({
    calendarId: 'primary',
    requestBody: event,
  });

  return {
    id: res.data.id,
    title: res.data.summary,
    start: res.data.start.dateTime || res.data.start.date,
    end: res.data.end.dateTime || res.data.end.date,
    link: res.data.htmlLink,
    message: 'Google Calendar event created.',
  };
}

export async function deleteGcalEvent(userId, { event_id }) {
  const cal = getCalendarClient(userId);
  if (!cal) return { error: 'Google not connected.' };

  await cal.events.delete({ calendarId: 'primary', eventId: event_id });
  return { message: `Google Calendar event deleted.` };
}

export async function getTodayGcalEvents(userId) {
  try {
    const result = await listGcalEvents(userId, {});
    if (result.error) return [];
    return result.events;
  } catch {
    return [];
  }
}
