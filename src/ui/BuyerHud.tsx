import React, { useState } from 'react';
import { ArrowUpRight, CheckCircle2, ChevronDown, ChevronUp, Circle, Sparkles, Star } from 'lucide-react';
import { BuyerEvaluation, BuyerGoalAction, BuyerProfile } from '../data/buyers';

interface Props {
  buyer: BuyerProfile;
  evaluation: BuyerEvaluation;
  onGoalClick: (action?: BuyerGoalAction) => void;
  onSellHouse: () => void;
  onSwitchBuyer: () => void;
}

export const BuyerHud: React.FC<Props> = ({
  buyer,
  evaluation,
  onGoalClick,
  onSellHouse,
  onSwitchBuyer,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  return (
    <aside className={`buyer-hud panel-glass ${collapsed ? 'collapsed' : ''}`} data-testid="buyer-hud">
      <div className="buyer-hud-head" onClick={() => setCollapsed((c) => !c)}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="buyer-avatar">{buyer.emoji}</span>
          <div>
            <div className="buyer-name">{buyer.name}</div>
            <div className="buyer-stars-row">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  size={12}
                  fill={n <= evaluation.stars ? '#e5a93c' : 'none'}
                  color={n <= evaluation.stars ? '#e5a93c' : '#cbb9a2'}
                />
              ))}
              <span style={{ fontSize: 11, fontWeight: 800, color: 'var(--teal-dark)', marginLeft: 4 }}>
                {evaluation.doneCount}/{evaluation.totalCount}
              </span>
            </div>
          </div>
        </div>
        <button type="button" className="btn-icon" style={{ width: 30, height: 30 }} title={collapsed ? 'Expand Brief' : 'Minimize Brief'}>
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
        </button>
      </div>

      {!collapsed && (
        <>
          <p className="buyer-quote">{buyer.quote}</p>

          <div className="buyer-progress-track">
            <div className="buyer-progress-fill" style={{ width: `${evaluation.percent}%` }} />
          </div>

          <ul className="buyer-goal-list">
            {evaluation.goals.map((g) => (
              <li key={g.id} className={g.done ? 'done' : 'clickable'}>
                <button
                  type="button"
                  className="buyer-goal-btn"
                  data-testid={`buyer-goal-${g.id}`}
                  disabled={g.done}
                  onClick={() => onGoalClick(g.action)}
                  title={g.done ? 'Completed!' : 'Tap to jump straight to what you need'}
                >
                  {g.done ? (
                    <CheckCircle2 size={14} color="#2ea663" style={{ flexShrink: 0, marginTop: 1 }} />
                  ) : (
                    <Circle size={14} color="#b8a58e" style={{ flexShrink: 0, marginTop: 1 }} />
                  )}
                  <span style={{ flex: 1 }}>{g.label}</span>
                  {!g.done && g.action && (
                    <ArrowUpRight size={13} className="goal-jump-icon" />
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
            <button
              type="button"
              className="btn-pill primary"
              data-testid="sell-house-btn"
              style={{ flex: 1 }}
              onClick={onSellHouse}
            >
              <Sparkles size={14} />
              Show &amp; Sell (${Math.round(evaluation.offerValue / 1000)}k)
            </button>
            <button type="button" className="btn-pill" onClick={onSwitchBuyer} title="Pick another buyer">
              Buyers
            </button>
          </div>
        </>
      )}
    </aside>
  );
};
