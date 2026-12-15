import React from 'react';
import { ArrowRight, Sparkles, Star, X } from 'lucide-react';
import { BuyerEvaluation, BuyerProfile } from '../data/buyers';

interface Props {
  buyer: BuyerProfile;
  evaluation: BuyerEvaluation;
  hasNextBuyer: boolean;
  onNextBuyer: () => void;
  onKeepDecorating: () => void;
  onSwitchToDesign: () => void;
}

export const SaleModal: React.FC<Props> = ({
  buyer,
  evaluation,
  hasNextBuyer,
  onNextBuyer,
  onKeepDecorating,
  onSwitchToDesign,
}) => {
  const profit = Math.max(0, evaluation.offerValue - buyer.baseValue);

  return (
    <div className="modal-backdrop" onClick={onKeepDecorating} data-testid="sale-modal">
      <div className="modal-card panel-glass" onClick={(e) => e.stopPropagation()} style={{ textAlign: 'center' }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: -10 }}>
          <button type="button" className="btn-icon" onClick={onKeepDecorating}>
            <X size={16} />
          </button>
        </div>

        <div style={{ fontSize: 44, lineHeight: 1 }}>{buyer.emoji}</div>
        <h2 className="drawer-title" style={{ fontSize: 24 }}>
          {evaluation.stars >= 4 ? 'House Sold! 🎉' : 'Buyer Offer Received! 🏡'}
        </h2>

        <div style={{ display: 'flex', justifyContent: 'center', gap: 5 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={26}
              fill={n <= evaluation.stars ? '#f0b13b' : 'none'}
              color={n <= evaluation.stars ? '#e09a20' : '#d2c2ad'}
            />
          ))}
        </div>

        <p style={{ margin: '2px 0', fontSize: 14, color: 'var(--ink-soft)', fontWeight: 700, fontStyle: 'italic' }}>
          {evaluation.reaction}
        </p>

        <div className="sale-offer-box">
          <div>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-soft)', textTransform: 'uppercase' }}>
              {buyer.name}&apos;s Cozy Offer
            </div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 30, fontWeight: 700, color: 'var(--teal-dark)' }}>
              ${evaluation.offerValue.toLocaleString()}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--ink-soft)' }}>Cozy Value Added</div>
            <div style={{ fontSize: 16, fontWeight: 800, color: '#268952' }}>
              +${profit.toLocaleString()}
            </div>
          </div>
        </div>

        <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', fontWeight: 700 }}>
          Matched {evaluation.doneCount} of {evaluation.totalCount} buyer wishes ({evaluation.percent}%)
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 4 }}>
          {hasNextBuyer && (
            <button type="button" className="cta-play" onClick={onNextBuyer}>
              <Sparkles size={17} />
              Next Buyer Challenge
              <ArrowRight size={17} />
            </button>
          )}
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="btn-pill" style={{ flex: 1 }} onClick={onKeepDecorating}>
              Keep Decorating
            </button>
            <button type="button" className="btn-pill" style={{ flex: 1 }} onClick={onSwitchToDesign}>
              Free Design Mode
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
