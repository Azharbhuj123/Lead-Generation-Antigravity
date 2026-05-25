import { useState } from 'react';
import Badge from '../Badge';
import AiResponseBox from '../AiResponseBox';
import { useApp } from '../../context/AppContext';
import { formatValue } from '../../utils/helpers';

export default function OffersPanel() {
  const { state, addOffer, removeOffer, askClaude } = useApp();
  const [form, setForm] = useState({
    name: '',
    price: '',
    type: 'One-time',
    who: '',
    outcome: '',
  });
  const [ai, setAi] = useState({ loading: false, content: '', active: false });

  const handleAdd = () => {
    if (!form.name.trim()) return;
    addOffer({
      name: form.name.trim(),
      who: form.who || '—',
      outcome: form.outcome || '—',
      price: form.price || 0,
      type: form.type,
    });
    setForm({ name: '', price: '', type: 'One-time', who: '', outcome: '' });
  };

  const aiRefineOffer = async () => {
    setAi({ loading: true, content: '', active: true });
    const prompt = `You are a B2B offer positioning expert specialising in health tech. Analyse these offers and give sharp positioning advice.

Offers:
${state.offers.map((o) => `- ${o.name}: For ${o.who}. Promise: ${o.outcome}. Price: $${o.price} (${o.type})`).join('\n')}

Give:
1. Which offer is strongest and why (2 sentences)
2. One specific improvement for the weakest offer
3. A better outcome statement for the flagship offer (rewrite it)
4. Pricing opinion — are they leaving money on the table?

Be direct. No generic advice.`;

    try {
      const text = await askClaude(prompt);
      setAi({ loading: false, content: text, active: true });
    } catch (e) {
      setAi({ loading: false, content: e.message || 'API error.', active: true });
    }
  };

  return (
    <>
      <div className="topbar">
        <div>
          <div className="page-title">Offer Positioning</div>
          <div className="page-sub">AI-refined packages that convert</div>
        </div>
        <div className="topbar-actions">
          <button type="button" className="btn btn-ai" onClick={aiRefineOffer}>
            🧠 AI Refine Positioning
          </button>
        </div>
      </div>
      <div className="content">
        {state.offers.map((o, i) => (
          <div
            key={o.id ?? i}
            className={`offer-card ${o.featured ? 'featured' : ''}`}
          >
            {o.featured && (
              <>
                <Badge variant="green">Flagship offer</Badge>
                <br />
              </>
            )}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                gap: 16,
              }}
            >
              <div style={{ flex: 1 }}>
                <div className="offer-name">{o.name}</div>
                <div className="offer-icp">For: {o.who}</div>
                <div className="offer-promise">{o.outcome}</div>
                <Badge variant="gray">{o.type}</Badge>
              </div>
              <div style={{ textAlign: 'right', flexShrink: 0 }}>
                <div className="offer-price">{formatValue(o.price)}</div>
                <div className="offer-type">{o.type}</div>
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  style={{ marginTop: 10 }}
                  onClick={() => removeOffer(i)}
                >
                  Remove
                </button>
              </div>
            </div>
          </div>
        ))}

        <div className="card">
          <div className="card-title">CREATE NEW OFFER</div>
          <div className="form-row">
            <div className="form-field-wide">
              <span className="label">Offer name</span>
              <input
                className="input"
                placeholder="e.g. Clinic Growth Sprint"
                value={form.name}
                onChange={(e) =>
                  setForm((f) => ({ ...f, name: e.target.value }))
                }
              />
            </div>
            <div className="form-field">
              <span className="label">Price ($)</span>
              <input
                className="input"
                type="number"
                placeholder="1500"
                value={form.price}
                onChange={(e) =>
                  setForm((f) => ({ ...f, price: e.target.value }))
                }
              />
            </div>
            <div className="form-field">
              <span className="label">Type</span>
              <select
                className="input"
                value={form.type}
                onChange={(e) =>
                  setForm((f) => ({ ...f, type: e.target.value }))
                }
              >
                <option>One-time</option>
                <option>Monthly retainer</option>
                <option>Per seat</option>
                <option>Custom</option>
              </select>
            </div>
          </div>
          <div className="form-row">
            <div className="form-field">
              <span className="label">Who it&apos;s for (ICP)</span>
              <textarea
                className="input"
                rows={2}
                placeholder="Private clinic owners with 5-20 staff..."
                value={form.who}
                onChange={(e) =>
                  setForm((f) => ({ ...f, who: e.target.value }))
                }
              />
            </div>
            <div className="form-field">
              <span className="label">Key outcome / promise</span>
              <textarea
                className="input"
                rows={2}
                placeholder="Book 30 more patients per month..."
                value={form.outcome}
                onChange={(e) =>
                  setForm((f) => ({ ...f, outcome: e.target.value }))
                }
              />
            </div>
          </div>
          <div className="flex-gap">
            <button type="button" className="btn btn-accent" onClick={handleAdd}>
              Add Offer
            </button>
            <button type="button" className="btn btn-ai" onClick={aiRefineOffer}>
              🧠 AI Refine Positioning
            </button>
          </div>
          <AiResponseBox
            label="🧠 AI POSITIONING ADVICE"
            content={ai.content}
            loading={ai.loading}
            active={ai.active}
          />
        </div>
      </div>
    </>
  );
}
