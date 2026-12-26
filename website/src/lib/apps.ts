export type App = { id: string; name: string };

/** The first eight are on the dock. Icons are in public/icons and belong to their owners. */
export const APPS: App[] = [
  { id: 'ghostty', name: 'Ghostty' },
  { id: 'chrome', name: 'Chrome' },
  { id: 'slack', name: 'Slack' },
  { id: 'whatsapp', name: 'WhatsApp' },
  { id: 'notes', name: 'Notes' },
  { id: 'music', name: 'Music' },
  { id: 'mail', name: 'Mail' },
  { id: 'calendar', name: 'Calendar' },
  { id: 'obsidian', name: 'Obsidian' },
  { id: 'safari', name: 'Safari' },
  { id: 'photos', name: 'Photos' },
  { id: 'finder', name: 'Finder' },
];

export const DOCK_APPS = APPS.slice(0, 8);

/** The app list on the phone, in the order the real app shows it. */
export const LISTED_APPS: (App & { running?: boolean })[] = [
  { id: 'app-store', name: 'App Store' },
  { id: 'calculator', name: 'Calculator' },
  { id: 'calendar', name: 'Calendar' },
  { id: 'clock', name: 'Clock' },
  { id: 'contacts', name: 'Contacts' },
  { id: 'dictionary', name: 'Dictionary' },
  { id: 'facetime', name: 'FaceTime' },
  { id: 'finder', name: 'Finder', running: true },
  { id: 'freeform', name: 'Freeform' },
  { id: 'ghostty', name: 'Ghostty', running: true },
  { id: 'chrome', name: 'Google Chrome', running: true },
  { id: 'mail', name: 'Mail' },
  { id: 'maps', name: 'Maps' },
  { id: 'messages', name: 'Messages' },
  { id: 'music', name: 'Music', running: true },
  { id: 'notes', name: 'Notes' },
  { id: 'obsidian', name: 'Obsidian' },
  { id: 'photos', name: 'Photos' },
  { id: 'podcasts', name: 'Podcasts' },
  { id: 'preview', name: 'Preview' },
  { id: 'reminders', name: 'Reminders' },
  { id: 'safari', name: 'Safari' },
  { id: 'slack', name: 'Slack', running: true },
  { id: 'whatsapp', name: 'WhatsApp', running: true },
];

export const iconUrl = ({ id }: App) => `/icons/${id}.webp`;
