import { useCallback, useState } from 'react';

export type DockAction = 'open' | 'hide' | 'quit';

/** Apps that are running, and the windows on screen with the front one last. */
export type DockState = { running: string[]; windows: string[] };

const NOTHING: DockState = { running: [], windows: [] };
const without = (list: string[], id: string) => list.filter((other) => other !== id);

export function useDock() {
  const [dock, setDock] = useState(NOTHING);

  const act = useCallback((action: DockAction, id: string) => {
    setDock(({ running, windows }) => {
      if (action === 'open') return { running: [...without(running, id), id], windows: [...without(windows, id), id] };
      return { running: action === 'quit' ? without(running, id) : running, windows: without(windows, id) };
    });
  }, []);
  const reset = useCallback(() => setDock(NOTHING), []);

  return { dock, act, reset };
}
