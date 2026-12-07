import { useEffect, useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { useStore } from '../store/careerStore';
import { CATEGORIES } from '../game/data/categories';
import { fullName } from '../game/core';
import { Flag, Helmet } from '../ui/components/kit';
import { PadHints, useActionHints } from '../ui/GamepadNav';
import { Logo } from '../ui/components/Logo';
import './layout.css';

interface Tab {
  to: string;
  label: string;
  match: (p: string) => boolean;
}

export default function CareerLayout() {
  const career = useStore((s) => s.career);
  const close = useStore((s) => s.closeCareer);
  const nav = useNavigate();
  const loc = useLocation();
  const p = career ? career.drivers[career.playerId] : null;
  const team = p?.teamId && career ? career.teams[p.teamId] : null;
  const tabs: Tab[] = [
    { to: '/painel', label: 'Painel', match: (x) => x === '/painel' },
    { to: '/fim-de-semana', label: 'Fim de semana', match: (x) => x === '/fim-de-semana' },
    { to: '/classificacao', label: 'Classificação', match: (x) => x === '/classificacao' },
    { to: '/calendario', label: 'Calendário', match: (x) => x === '/calendario' },
    { to: team ? `/equipe/${team.id}` : '/painel', label: 'Equipe', match: (x) => x.startsWith('/equipe') },
    { to: '/piloto/player', label: 'Piloto', match: (x) => x.startsWith('/piloto') },
    { to: '/noticias', label: 'Notícias', match: (x) => x === '/noticias' },
    { to: '/legado', label: 'Legado', match: (x) => x === '/legado' },
  ];
  const idx = Math.max(0, tabs.findIndex((t) => t.match(loc.pathname)));
  const [menu, setMenu] = useState(false);
  const hints = useActionHints();
  useEffect(() => {
    if (!menu) return;
    const id = setTimeout(() => document.querySelector<HTMLElement>('.gmenu-first')?.focus(), 40);
    return () => clearTimeout(id);
  }, [menu]);

  useEffect(() => {
    // foco inicial na tela para quem usa controle
    const id = setTimeout(() => {
      if (document.body.dataset.input === 'pad' || document.body.dataset.input === 'keys') {
        const el = document.querySelector<HTMLElement>('.content [data-autofocus], .content .btn.primary, .content button');
        el?.focus({ preventScroll: true });
      }
    }, 380);
    return () => clearTimeout(id);
  }, [loc.pathname]);

  if (!career || !p) return <Navigate to="/" replace />;
  if (career.phase === 'offers' && loc.pathname !== '/propostas') return <Navigate to="/propostas" replace />;
  if (career.phase === 'season-end' && !['/temporada', '/propostas'].includes(loc.pathname) && !loc.pathname.startsWith('/piloto') && !loc.pathname.startsWith('/classificacao')) return <Navigate to="/temporada" replace />;
  const s = career.season;
  const cat = CATEGORIES[s.category];
  const w = s.rounds[s.currentRound];
  const inSeason = career.phase === 'season';
  const go = (d: number) => nav(tabs[(idx + d + tabs.length) % tabs.length].to);

  return (
    <div className="shell" style={{ ['--cat' as string]: cat.accent }}>
      <div className="shell-bg" />
      <header className="gbar">
        <div className="gbar-logo" onClick={() => nav('/painel')}>
          <Logo size="sm" sub={`${cat.shortName} · ${career.year}`} />
        </div>
        {inSeason ? (
          <nav className="gtabs">
            <button className="gtab-bump" data-tab-prev onClick={() => go(-1)} tabIndex={-1}>
              <span className="glyph g-LB">LB</span>
            </button>
            {tabs.map((t, i) => (
              <button key={t.label} className={'gtab' + (i === idx ? ' on' : '')} onClick={() => nav(t.to)} tabIndex={-1}>
                {t.label}
              </button>
            ))}
            <button className="gtab-bump" data-tab-next onClick={() => go(1)} tabIndex={-1}>
              <span className="glyph g-RB">RB</span>
            </button>
          </nav>
        ) : (
          <div className="gtabs-title display">{career.phase === 'offers' ? 'Mercado de pilotos' : 'Fim de temporada'}</div>
        )}
        <div className="gbar-right">
          {inSeason && w && loc.pathname !== '/fim-de-semana' && (
            <button className="btn primary sm gbar-go" data-pad-y data-hint="Ir para a pista" onClick={() => nav('/fim-de-semana')}>
              <span className="glyph g-Y only-pad">Y</span> Ir para a pista
            </button>
          )}
          <div className="gdriver" onClick={() => nav('/piloto/player')}>
            <Helmet driver={p} size={34} />
            <div>
              <b>{fullName(p)}</b>
              <span>
                <Flag code={p.nationality} size={11} /> {team?.name ?? 'Sem equipe'}
              </span>
            </div>
          </div>
          <button className="gicon" title="Menu" data-pad-start data-hint="Menu" onClick={() => setMenu(true)} tabIndex={-1}>
            ☰
          </button>
          {inSeason && <button className="sr-only" data-pad-view data-hint="Classificação" onClick={() => nav('/classificacao')} tabIndex={-1} aria-label="Classificação" />}
        </div>
      </header>
      <main className="content">
        <AnimatePresence mode="wait">
          <motion.div
            key={loc.pathname}
            className="content-page"
            initial={{ opacity: 0, x: 14 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -14 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>
      <footer className="gfoot">
        <PadHints
          items={[
            { pad: 'A', key: 'Enter', label: 'Selecionar' },
            { pad: 'B', key: 'Esc', label: 'Voltar' },
            ...(inSeason ? [{ pad: 'LB' as const, key: 'Q/E', label: 'Abas' }] : []),
            ...(hints.x ? [{ pad: 'X' as const, key: 'X', label: hints.x }] : []),
            ...(hints.y ? [{ pad: 'Y' as const, key: 'Y', label: hints.y }] : []),
            ...(hints.view ? [{ pad: 'VIEW' as const, key: 'Tab', label: hints.view }] : []),
            { pad: 'START' as const, key: 'M', label: 'Menu' },
            { pad: 'RS' as const, key: 'PgDn', label: 'Rolar' },
          ]}
        />
      </footer>
      {menu && (
        <div className="gmenu" data-modal onClick={(e) => e.target === e.currentTarget && setMenu(false)}>
          <div className="gmenu-card">
            <div className="eyebrow">{cat.name} · {career.year}</div>
            <div className="gmenu-title display">Menu</div>
            <button className="gmenu-item gmenu-first" data-back data-pad-start onClick={() => setMenu(false)}>
              Continuar
            </button>
            {inSeason && (
              <button className="gmenu-item" onClick={() => (setMenu(false), nav('/fim-de-semana'))}>
                Ir para a pista
              </button>
            )}
            <button className="gmenu-item" onClick={() => (setMenu(false), nav('/opcoes-carreira'))}>
              Opções e controles
            </button>
            <button
              className="gmenu-item"
              onClick={() => {
                close();
                nav('/');
              }}
            >
              Salvar e voltar ao menu principal
            </button>
            <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>O progresso é salvo automaticamente após cada sessão.</div>
          </div>
        </div>
      )}
    </div>
  );
}
