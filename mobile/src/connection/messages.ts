export type App = {
  id: string;
  name: string;
  iconHash: string;
  canQuit: boolean;
  running: boolean;
  active: boolean;
  hidden: boolean;
  lastUsed: number | null;
};

export type AppState = Pick<App, 'id' | 'running' | 'active' | 'hidden' | 'lastUsed'>;
export type AppAction = 'open' | 'hide' | 'quit' | 'forceQuit';
export type IconSize = 128 | 384;
export type ErrorName = 'notFound' | 'stillRunning' | 'notAllowed' | 'failed' | 'disconnected' | 'timeout';

export type FromMac =
  | { type: 'apps'; requestId: number; apps: App[] }
  | { type: 'icon'; requestId: number; id: string; size: IconSize; hash: string; png: string }
  | ({ type: 'state' } & AppState)
  | { type: 'result'; requestId: number; ok: boolean; error: ErrorName | null };

export type Reply = Exclude<FromMac, { type: 'state' }>;

export type Request =
  | { type: 'listApps' }
  | { type: 'getIcon'; id: string; size: IconSize }
  | { type: AppAction; id: string };

export function updateApp(apps: App[], change: AppState): App[] {
  return apps.map((app) => (app.id === change.id ? { ...app, ...change } : app));
}

export function searchApps(apps: App[], query: string): App[] {
  const wanted = query.trim().toLowerCase();
  return wanted ? apps.filter((app) => app.name.toLowerCase().includes(wanted)) : apps;
}

/** The first dock after pairing: the apps running now, front app and last used first. */
export function firstDock(apps: App[], keys: number): string[] {
  return apps
    .filter((app) => app.running)
    .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastUsed ?? 0) - (a.lastUsed ?? 0))
    .slice(0, keys)
    .map((app) => app.id);
}

export function explainError(action: AppAction, name: string, error: ErrorName): string {
  switch (error) {
    case 'stillRunning':
      return `${name} is still open. It may be asking about unsaved work.`;
    case 'notFound':
      return `${name} is no longer on your Mac.`;
    case 'notAllowed':
      return `${name} can't be closed.`;
    case 'disconnected':
    case 'timeout':
      return 'Your Mac did not answer.';
    case 'failed': {
      const verb = { open: 'open', hide: 'hide', quit: 'quit', forceQuit: 'force quit' }[action];
      return `Your Mac could not ${verb} ${name}.`;
    }
  }
}
