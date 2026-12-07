import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useStore } from '../store/careerStore';
import type { CareerState, Offer } from '../game/types';
import { CAR_LABELS } from '../game/types';
import { CATEGORIES } from '../game/data/categories';
import { carScore, fullName, overall } from '../game/core';
import { AttrBar, CategoryTag, Flag, TeamBadge, fmtMoney } from '../ui/components/kit';
import './offers.css';

const STATUS: Record<Offer['status'], string> = { primeiro: '1º piloto', segundo: '2º piloto', igual: 'Pilotos iguais' };

export function OfferCard({ c, offer, onAccept, highlight }: { c: CareerState; offer: Offer; onAccept: () => void; highlight?: boolean }) {
  const team = c.teams[offer.teamId];
  const [confirm, setConfirm] = useState(false);
  const mates = team.driverIds.filter((id) => id !== c.playerId).map((id) => c.drivers[id]).filter(Boolean);
  const car = team.car;
  return (
    <motion.div layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="panel offer" style={{ borderColor: highlight ? 'var(--accent)' : undefined }}>
      <div style={{ height: 5, background: `linear-gradient(90deg, ${team.primary} 0 70%, ${team.secondary} 70%)` }} />
      <div className="offer-body">
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <div className="row">
            <TeamBadge team={team} size={46} />
            <div>
              <div className="display" style={{ fontSize: 24 }}>
                {team.name}
              </div>
              <div className="row muted" style={{ fontSize: 12, gap: 6 }}>
                <Flag code={team.nationality} size={12} /> Fundada em {team.founded} · Reputação {team.reputation}
              </div>
            </div>
          </div>
          <CategoryTag cat={offer.category} />
        </div>
        <p className="dim offer-msg">
          {offer.message}
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          <Mini label="Salário/ano" value={fmtMoney(offer.salary)} />
          <Mini label="Duração" value={`${offer.years} ${offer.years > 1 ? 'anos' : 'ano'}`} />
          <Mini label="Posição" value={STATUS[offer.status]} />
          <Mini label="Carro" value={Math.round(carScore(car)).toString()} />
        </div>
        <div className="panel" style={{ padding: 12, background: 'var(--bg-2)' }}>
          <div className="eyebrow">Objetivo da equipe</div>
          <div style={{ fontWeight: 600, marginTop: 4 }}>{offer.objective.label}</div>
        </div>
        <div style={{ display: 'grid', gap: 4 }}>
          {(['topSpeed', 'aero', 'cornering', 'reliability'] as const).map((k) => (
            <AttrBar key={k} label={CAR_LABELS[k]} value={car[k]} />
          ))}
        </div>
        {mates.length > 0 && (
          <div className="muted" style={{ fontSize: 12.5 }}>
            {mates.length > 1 ? 'Pilotos atuais (um deles perde a vaga)' : 'Companheiro'}: <b className="dim">{mates.map((m) => `${fullName(m)} (${Math.round(overall(m.attrs))})`).join(', ')}</b>
          </div>
        )}
        {offer.releaseClause && <div className="muted" style={{ fontSize: 12 }}>Inclui cláusula de saída para categorias superiores.</div>}
        <div style={{ flex: 1 }} />
        {!confirm ? (
          <button className="btn primary" onClick={() => setConfirm(true)}>
            Aceitar proposta
          </button>
        ) : (
          <div className="row">
            <button className="btn primary" onClick={onAccept} style={{ flex: 1 }}>
              Confirmar assinatura
            </button>
            <button className="btn ghost" onClick={() => setConfirm(false)}>
              Cancelar
            </button>
          </div>
        )}
      </div>
    </motion.div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="offer-mini">
      <span className="eyebrow" style={{ fontSize: 9.5 }}>
        {label}
      </span>
      <b>{value}</b>
    </div>
  );
}

export default function Offers() {
  const c = useStore((s) => s.career)!;
  const accept = useStore((s) => s.acceptOffer);
  const nav = useNavigate();
  const p = c.drivers[c.playerId];
  return (
    <div className="offers-page">
      <div className="page-head">
        <div>
          <div className="eyebrow">Mercado · {c.year}</div>
          <h1 className="display">Propostas para {fullName(p)}</h1>
          <p className="dim" style={{ margin: '4px 0 0' }}>
            Escolha onde começar. Equipes maiores trazem carros melhores, mas também cobram mais. No {CATEGORIES.kart.name}, tudo começa aqui.
          </p>
        </div>
      </div>
      <div className="offers-row" style={{ gridTemplateColumns: `repeat(${Math.min(4, c.offers.length)}, minmax(0, 1fr))` }}>
        {c.offers.map((o) => (
          <OfferCard
            key={o.id}
            c={c}
            offer={o}
            onAccept={() => {
              accept(o.id);
              nav('/painel');
            }}
          />
        ))}
      </div>
    </div>
  );
}
