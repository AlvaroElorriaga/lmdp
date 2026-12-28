import { useEffect, useRef, useState } from 'react';
import { StoreProvider, useApp } from './data/store';
import { Toaster, useRoute, go, toast, useAct } from './components/ui';
import { claimDaily, mentesToPay, runLazyJobs } from './data/actions';
import { backend } from './data/backend';
import { demoMode } from './firebase';
import { predsToPay, todo } from './lib/bets';
import { Home } from './pages/Home';
import { BetPage } from './pages/BetPage';
import { CreateBet, CreateDuel } from './pages/Create';
import { QuedadaPage } from './pages/QuedadaPage';
import { Porra } from './pages/Porra';
import { RankingPage, Tienda, Muro, Perfil } from './pages/Ranking';
import { Juegos, GeoGame, WorldGame, Trivia, Wordle, Predicciones } from './pages/Juegos';
import { PalabraRara, MasOMenos, MeConoces } from './pages/JuegosNuevos';
import { Mentes } from './pages/Mentes';
import { Casino } from './pages/Casino';
import { Ajustes, ProfileForm } from './pages/Ajustes';
import { LivePage } from './pages/Directo';
import { Admin } from './pages/Admin';
import { Votar } from './pages/Votar';
import { Semana } from './pages/Semana';
import { FEATURES } from './lib/economy';

function Login() {
  const s = useApp();
  const { busy, run } = useAct();
  const [email, setEmail] = useState('');
  const [pass, setPass] = useState('');
  return (
    <div className="login">
      <div className="logo">LMDP</div>
      <div className="center muted">Las apuestas de la cuadrilla. Solo con cuenta creada por Alvaro.</div>
      <input type="email" autoComplete="username" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
      <input type="password" autoComplete="current-password" placeholder="Contraseña" value={pass} onChange={(e) => setPass(e.target.value)} />
      <button className="btn primary" disabled={busy} onClick={() => run(() => s.login(email, pass).catch(() => { throw new Error('Email o contraseña incorrectos'); }))}>Entrar</button>
    </div>
  );
}

function Setup() {
  const s = useApp();
  return (
    <div className="login">
      <div className="logo">LMDP</div>
      <h2 className="center">¡Bienvenido! ¿Cómo te llamas?</h2>
      <div className="center dim">Empiezas con 1.000 monedas. Cada día que entras, 10 más, y cada lunes 100.</div>
      <ProfileForm cta="Empezar" onSave={(v) => backend.set('users', s.uid!, { ...v, isAdmin: s.users.length === 0, createdAt: Date.now(), notif: {} })} />
    </div>
  );
}

function Tabs() {
  const s = useApp();
  const r = useRoute();
  const tab = r[0] ?? '';
  const n = todo(s).length + predsToPay(s).length;
  const t = (id: string, path: string, ic: string, label: string, dot?: number) => (
    <button className={tab === id || (id === '' && ['apuesta', 'crear', 'duelo', 'quedada', 'directo'].includes(tab)) || (id === 'juegos' && ['juego', 'casino'].includes(tab)) || (id === 'ranking' && ['tienda', 'muro', 'perfil', 'ajustes', 'admin'].includes(tab)) ? 'on' : ''} onClick={() => go(path)}>
      <span className="ic">{ic}</span>{label}{dot ? <span className="dot">{dot}</span> : null}
    </button>
  );
  return (
    <nav className="tabs"><div className="in">
      {t('', '#/', '🎲', 'Apuestas', n)}
      {FEATURES.porra && t('porra', '#/porra', '⚽', 'Porra')}
      {t('juegos', '#/juegos', '🎮', 'Juegos')}
      {t('ranking', '#/ranking', '🏆', 'Ranking')}
    </div></nav>
  );
}

function Router() {
  const r = useRoute();
  const [a, b] = r;
  switch (a) {
    case 'apuesta': return <BetPage id={b} />;
    case 'crear': return <CreateBet ideas={b === 'ideas'} />;
    case 'duelo': return <CreateDuel />;
    case 'quedada': return <QuedadaPage />;
    case 'directo': return <LivePage id={b} />;
    case 'porra': return <Porra />;
    case 'juegos': return <Juegos />;
    case 'juego':
      if (b === 'geo') return <GeoGame />;
      if (b === 'mundo') return <WorldGame />;
      if (b === 'trivial') return <Trivia />;
      if (b === 'palabra') return <Wordle />;
      if (b === 'rara') return <PalabraRara />;
      if (b === 'mentes') return <Mentes />;
      if (b === 'masomenos') return <MasOMenos />;
      if (b === 'conoces') return <MeConoces />;
      if (b === 'predicciones') return <Predicciones />;
      return <Juegos />;
    case 'casino': return <Casino />;
    case 'ranking': return <RankingPage />;
    case 'tienda': return <Tienda />;
    case 'muro': return <Muro />;
    case 'perfil': return <Perfil uid={b} />;
    case 'ajustes': return <Ajustes />;
    case 'admin': return <Admin />;
    case 'votar': return <Votar />;
    case 'semana': return <Semana />;
    default: return <Home />;
  }
}

function Shell() {
  const s = useApp();
  const claimed = useRef(false);
  useEffect(() => {
    if (!s.me || claimed.current) return;
    claimed.current = true;
    claimDaily().then((n) => { if (n) toast(`+${n} monedas por entrar hoy`, 'ok'); }).catch(console.warn);
  }, [s.me]);
  useEffect(() => {
    if (!s.me) return;
    const t = setTimeout(() => runLazyJobs(), 1500);
    return () => clearTimeout(t);
  }, [s.me, s.today, s.week, s.matches.length, s.geoRounds.length, s.users.length, mentesToPay(s).length, s.gamesReady, s.holdings.filter((h) => h.qty > 0).length]);
  if (!s.ready) return <div className="splash"><div className="logo">LMDP</div></div>;
  if (!s.uid) return <Login />;
  if (!s.me) return <Setup />;
  return (
    <div className="app">
      {demoMode && <div className="demo-bar">Modo prueba · eres {s.me.name} · <a onClick={() => go('#/ajustes')}>cambiar</a></div>}
      <Router />
      <Tabs />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <Shell />
      <Toaster />
    </StoreProvider>
  );
}
