import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Profile } from './lib/types';
import { store } from './lib/store';
import { loadTheme, saveTheme, type Theme } from './lib/theme';
import { Eq } from './components/ui';

type Island = { text: string; sub?: string; color?: string } | null;
type Ctx = {
  me: Profile | null;
  ready: boolean;
  refreshMe: () => Promise<void>;
  notify: (text: string, sub?: string, color?: string) => void;
  theme: Theme;
  setTheme: (t: Theme) => void;
};

const AppCtx = createContext<Ctx>(null as never);
export const useApp = () => useContext(AppCtx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);
  const [island, setIsland] = useState<Island>(null);
  const [theme, setThemeState] = useState<Theme>(loadTheme());
  const timer = useRef<number>(0);

  useEffect(() => saveTheme(theme), [theme]);

  const refreshMe = useCallback(async () => {
    setMe(await store.me());
  }, []);

  useEffect(() => {
    refreshMe().finally(() => setReady(true));
    return store.onAuthChange((p) => setMe(p));
  }, [refreshMe]);

  const notify = useCallback((text: string, sub?: string, color?: string) => {
    window.clearTimeout(timer.current);
    setIsland({ text, sub, color });
    timer.current = window.setTimeout(() => setIsland(null), 2600);
  }, []);

  return (
    <AppCtx.Provider value={{ me, ready, refreshMe, notify, theme, setTheme: setThemeState }}>
      {children}
      {island && (
        <div className="island" role="status" key={island.text + island.sub}>
          <span className="dot" style={{ background: island.color || '#C8F45A' }}>
            <Eq height={16} />
          </span>
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, lineHeight: '18px' }}>
            <strong>{island.text}</strong>
            {island.sub && <span className="sub">{island.sub}</span>}
          </span>
        </div>
      )}
    </AppCtx.Provider>
  );
}
