const stamp = (d: Date) => d.toISOString().replace(/[-:]|\.\d+/g, "");
const plain = (s: string) => s.replace(/([,;\\])/g, "\\$1");
/** A browser has no calendar of its own, so it gets a file that any calendar opens. */
export async function addToCalendar(event: { title: string; start: Date; end: Date; place: string; url?: string }): Promise<void> {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Ljuset hemma//SV", "BEGIN:VEVENT", `UID:${stamp(event.start)}@ljuset`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(event.start)}`, `DTEND:${stamp(event.end)}`, `SUMMARY:${plain(event.title)}`, `LOCATION:${plain(event.place)}`, "END:VEVENT", "END:VCALENDAR"];
  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/calendar" }));
  Object.assign(document.createElement("a"), { href: url, download: "visning.ics" }).click();
}
