import { useMemo, useState } from 'react';
import { Logo } from '../ui/components/Logo';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useStore } from '../store/careerStore';
import { Showcase3D } from '../ui/components/Showcase3D';
import { CATEGORIES } from '../game/data/categories';
import { PadHints } from '../ui/GamepadNav';
import './menu.css';

export default function MainMenu() {
  const nav = useNavigate();
  const saves = useStore((s) => s.saves);
  const load = useStore((s) => s.load);
  const del = useStore((s) => s.deleteSave);
  const [showLoad, setShowLoad] = useState(false);
  const [confirmDel, setConfirmDel] = useState<number | null>(null);
  const colors = useMemo(() => ({ primary: '#e8112d', secondary: '#0d1117', accent: '#ffffff', helmet: '#ffd000', helmet2: '#111' }), []);
  const latest = saves[0];
  const go = (slot: number) => {
    if (load(slot)) nav('/painel');
  };
  return (
    <div className="menu">
      <div className="menu-bg" />
      <div className="menu-car">
        <Showcase3D spec={CATEGORIES.f1.spec} colors={colors} number={1} />
      </div>
      <div className="menu-left">
        <motion.div initial={{ opacity: 0, x: -30 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.6 }}>
          <Logo size="lg" />
          <p className="tagline">Do kart à Fórmula 1. Cada decisão importa, cada temporada conta.</p>
        </motion.div>
        <motion.div className="menu-buttons" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.07, delayChildren: 0.2 } } }}>
          {latest && (
            <MenuButton primary onClick={() => go(latest.slot)} title="Continuar" sub={`${latest.name} · ${latest.category} · ${latest.year}`} />
          )}
          <MenuButton primary={!latest} onClick={() => nav('/novo')} title="Nova carreira" sub="Crie seu piloto e comece no kart" />
          {saves.length > 0 && <MenuButton onClick={() => setShowLoad((v) => !v)} title="Carregar carreira" sub={`${saves.length} ${saves.length > 1 ? 'carreiras salvas' : 'carreira salva'}`} />}
          <MenuButton onClick={() => nav('/corrida-rapida')} title="Corrida rápida" sub="Qualquer pista, qualquer categoria" />
          <MenuButton onClick={() => nav('/opcoes')} title="Opções" sub="Controles, gráficos, assistências e som" />
        </motion.div>
        {showLoad && (
          <div className="saves fade-in">
            {saves.map((s) => (
              <div key={s.slot} className="save-row">
                <button className="save-main" onClick={() => go(s.slot)}>
                  <b>{s.name}</b>
                  <span>
                    {s.category} · {s.team} · {s.year}
                  </span>
                </button>
                {confirmDel === s.slot ? (
                  <>
                    <button className="btn sm" onClick={() => (del(s.slot), setConfirmDel(null))}>
                      Apagar
                    </button>
                    <button className="btn sm ghost" onClick={() => setConfirmDel(null)}>
                      Não
                    </button>
                  </>
                ) : (
                  <button className="btn sm ghost" onClick={() => setConfirmDel(s.slot)}>
                    Excluir
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
        <div className="menu-foot">
          <PadHints items={[{ pad: 'A', key: 'Enter', label: 'Selecionar' }, { pad: 'B', key: 'Esc', label: 'Voltar' }]} />
          <span className="muted">v0.2 · teclado, mouse ou controle</span>
        </div>
      </div>
      <p className="menu-legal">
        Jogo de fã independente e sem fins comerciais. Não tem nenhuma ligação com a FIA, a Formula 1, a F1.com, a FOM, as equipes ou os pilotos. Nomes de equipes e pilotos são usados apenas como referência; marcas pertencem aos seus donos.
      </p>
    </div>
  );
}

function MenuButton({ title, sub, onClick, primary }: { title: string; sub: string; onClick: () => void; primary?: boolean }) {
  return (
    <motion.button
      data-autofocus={primary ? '' : undefined}
      className={'menu-btn' + (primary ? ' primary' : '')}
      onClick={onClick}
      variants={{ h: { opacity: 0, x: -20 }, s: { opacity: 1, x: 0 } }}
      whileHover={{ x: 6 }}
    >
      <span className="mb-title">{title}</span>
      <span className="mb-sub">{sub}</span>
      <span className="mb-arrow">→</span>
    </motion.button>
  );
}
