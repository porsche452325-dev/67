import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './context';
import Login from './screens/Login';
import Feed from './screens/Feed';
import Explore from './screens/Explore';
import Inbox from './screens/Inbox';
import Thread from './screens/Thread';
import ProfileScreen from './screens/Profile';
import Create from './screens/Create';
import Settings from './screens/Settings';
import SpotifyCallback from './screens/SpotifyCallback';
import { Legal } from './screens/Settings';
import { Eq } from './components/ui';
import { LogoMark } from './components/Logo';
import { Sidebar } from './components/Sidebar';
import type { ReactElement } from 'react';

function Private({ children }: { children: ReactElement }) {
  const { me, ready } = useApp();
  const loc = useLocation();
  if (!ready)
    return (
      <div className="shell" style={{ alignItems: 'center', justifyContent: 'center', gap: 16 }} aria-busy="true">
        <LogoMark size={64} />
        <Eq color="var(--accent-ink)" height={22} />
      </div>
    );
  if (!me) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return (
    <div className="app-frame">
      <Sidebar />
      {children}
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/legal" element={<Legal />} />
      <Route path="/callback" element={<SpotifyCallback />} />
      <Route path="/" element={<Private><Feed /></Private>} />
      <Route path="/explore" element={<Private><Explore /></Private>} />
      <Route path="/messages" element={<Private><Inbox /></Private>} />
      <Route path="/messages/:username" element={<Private><Thread /></Private>} />
      <Route path="/me" element={<Private><ProfileScreen /></Private>} />
      <Route path="/u/:username" element={<Private><ProfileScreen /></Private>} />
      <Route path="/new" element={<Private><Create /></Private>} />
      <Route path="/settings" element={<Private><Settings /></Private>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
