import * as Calendar from "expo-calendar/legacy";

/** Opens the phone's own form for a new event, filled in. The app never reads the calendar, and asks for no leave to. */
export async function addToCalendar(event: { title: string; start: Date; end: Date; place: string; url?: string }): Promise<void> {
  await Calendar.createEventInCalendarAsync({ title: event.title, startDate: event.start, endDate: event.end, location: event.place, alarms: [{ relativeOffset: -60 }], timeZone: "Europe/Stockholm", ...(event.url ? { url: event.url } : {}) });
}
