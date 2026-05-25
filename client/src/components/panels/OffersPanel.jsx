import { useMemo, useRef, useState } from 'react';
import Badge from '../Badge';
import AiResponseBox from '../AiResponseBox';
import ConfirmDialog from '../leads/ConfirmDialog';
import AlertBanner from '../ui/AlertBanner';
import CustomSelect from '../ui/CustomSelect';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import IconButton from '../ui/IconButton';
import PageHeader from '../ui/PageHeader';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';

const OFFERS_META = TAB_PAGE_META.offers;
import { formatValue } from '../../utils/helpers';

const OFFER_TYPE_OPTIONS = [
  { value: 'One-time', label: 'One-time' },
  { value: 'Monthly retainer', label: 'Monthly retainer' },
  { value: 'Per seat', label: 'Per seat' },
  { value: 'Custom', label: 'Custom' },
];

const EMPTY_FORM = {
  name: '',
  price: '',
  type: 'One-time',
  who: '',
  outcome: '',
};

function OfferCardHeader({ icon, title, hint, action }) {
  return (
    <div className="offers-card-head">
      <div className="offers-card-head-main">
        {icon && (
          <span className="offers-card-icon" aria-hidden="true">
            <Icon name={icon} size={16} />
          </span>
        )}
        <div>
          <h2 className="offers-card-title">{title}</h2>
          {hint && <p className="offers-card-hint">{hint}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

function OfferCard({ offer, index, onRemove }) {
  return (
    <article
      className={`offers-offer-card ${offer.featured ? 'is-flagship' : ''}`}
    >
      <div className="offers-offer-top">
        {offer.featured ? (
          <span className="offers-flagship-badge">
            <Icon name="star" size={12} />
            Flagship
          </span>
        ) : (
          <span className="offers-offer-index">
            Offer {String(index + 1).padStart(2, '0')}
          </span>
        )}
        <IconButton
          icon="trash"
          label={`Remove ${offer.name}`}
          variant="btn-danger"
          onClick={onRemove}
        />
      </div>
      <h3 className="offers-offer-name">{offer.name}</h3>
      <p className="offers-offer-icp">
        <Icon name="users" size={14} />
        <span>{offer.who}</span>
      </p>
      <p className="offers-offer-promise">{offer.outcome}</p>
      <div className="offers-offer-footer">
        <Badge variant="gray">{offer.type}</Badge>
        <div className="offers-offer-price-block">
          <span className="offers-offer-price">{formatValue(offer.price)}</span>
        </div>
      </div>
    </article>
  );
}

export default function OffersPanel() {
  const { state, addOffer, removeOffer, askClaude } = useApp();

  const formRef = useRef(null);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [ai, setAi] = useState({ loading: false, content: '', active: false });
  const [deleteIndex, setDeleteIndex] = useState(null);
  const [toast, setToast] = useState(null);
  const [formError, setFormError] = useState(null);

  const offerStats = useMemo(() => {
    const offers = state.offers;
    const prices = offers
      .map((o) => Number(o.price) || 0)
      .filter((p) => p > 0);
    const total = offers.length;
    const flagship = offers.filter((o) => o.featured).length;
    const avg =
      prices.length > 0
        ? Math.round(prices.reduce((a, b) => a + b, 0) / prices.length)
        : 0;
    const max = prices.length > 0 ? Math.max(...prices) : 0;
    return { total, flagship, avg, max };
  }, [state.offers]);

  const showToast = (type, title, message) => {
    setToast({ type, title, message });
  };

  const handleAdd = () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError('Offer name is required.');
      return;
    }
    addOffer({
      name: form.name.trim(),
      who: form.who.trim() || '—',
      outcome: form.outcome.trim() || '—',
      price: form.price || 0,
      type: form.type,
    });
    setForm({ ...EMPTY_FORM });
    showToast('success', 'Offer added', `${form.name.trim()} is in your stack.`);
  };

  const aiRefineOffer = async () => {
    setFormError(null);
    if (!state.offers.length) {
      setFormError('Add at least one offer before running AI positioning.');
      return;
    }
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
      showToast('success', 'Analysis ready', 'Review positioning advice below.');
    } catch (e) {
      setAi({
        loading: false,
        content: e.message || 'API error.',
        active: true,
      });
      showToast('error', 'Analysis failed', e.message || 'Check your API key.');
    }
  };

  const copyAdvice = async () => {
    if (!ai.content) return;
    try {
      await navigator.clipboard.writeText(ai.content);
      showToast('success', 'Copied', 'Positioning advice copied to clipboard.');
    } catch {
      showToast('error', 'Copy failed', 'Could not access clipboard.');
    }
  };

  const scrollToForm = () => {
    formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <PageHeader
        className="offers-topbar"
        title={TAB_PAGE_TITLES.offers}
        subtitle={OFFERS_META.subtitle}
        icon={OFFERS_META.icon}
        eyebrow={OFFERS_META.eyebrow}
        actions={
          <>
            <button type="button" className="btn" onClick={scrollToForm}>
              <Icon name="plus" size={16} />
              New offer
            </button>
            <button
              type="button"
              className="btn btn-ai"
              onClick={aiRefineOffer}
              disabled={ai.loading || !state.offers.length}
            >
              {ai.loading ? (
                <Spinner size="sm" />
              ) : (
                <Icon name="sparkles" size={16} />
              )}
              {ai.loading ? 'Analysing…' : 'AI refine positioning'}
            </button>
          </>
        }
      />

      <div className="content offers-content">
        {toast && (
          <AlertBanner
            type={toast.type}
            title={toast.title}
            message={toast.message}
            onDismiss={() => setToast(null)}
            autoDismissMs={toast.type === 'error' ? 0 : 4500}
          />
        )}

        {formError && (
          <AlertBanner
            type="warning"
            message={formError}
            onDismiss={() => setFormError(null)}
            autoDismissMs={5000}
          />
        )}

        <section className="offers-stats" aria-label="Offer metrics">
          <div className="offers-stat">
            <span className="offers-stat-icon" aria-hidden="true">
              <Icon name="package" size={18} />
            </span>
            <div>
              <span className="offers-stat-label">Active offers</span>
              <span className="offers-stat-value">{offerStats.total}</span>
            </div>
          </div>
          <div className="offers-stat">
            <span className="offers-stat-icon offers-stat-icon--green" aria-hidden="true">
              <Icon name="star" size={18} />
            </span>
            <div>
              <span className="offers-stat-label">Flagship</span>
              <span className="offers-stat-value">{offerStats.flagship}</span>
            </div>
          </div>
          <div className="offers-stat">
            <span className="offers-stat-icon offers-stat-icon--blue" aria-hidden="true">
              <Icon name="dollar-sign" size={18} />
            </span>
            <div>
              <span className="offers-stat-label">Avg. price</span>
              <span className="offers-stat-value">
                {offerStats.avg ? formatValue(offerStats.avg) : '—'}
              </span>
            </div>
          </div>
          <div className="offers-stat">
            <span className="offers-stat-icon" aria-hidden="true">
              <Icon name="bar-chart" size={18} />
            </span>
            <div>
              <span className="offers-stat-label">Top price</span>
              <span className="offers-stat-value">
                {offerStats.max ? formatValue(offerStats.max) : '—'}
              </span>
            </div>
          </div>
        </section>

        <section className="card offers-card">
          <OfferCardHeader
            icon="package"
            title="Your offer stack"
            hint={
              state.offers.length
                ? `${state.offers.length} package${state.offers.length === 1 ? '' : 's'} in market`
                : 'Define what you sell before refining with AI'
            }
          />
          {state.offers.length ? (
            <div className="offers-grid">
              {state.offers.map((o, i) => (
                <OfferCard
                  key={o.id ?? i}
                  offer={o}
                  index={i}
                  onRemove={() => setDeleteIndex(i)}
                />
              ))}
            </div>
          ) : (
            <EmptyState
              iconName="package"
              title="No offers yet"
              description="Add your flagship package and any tiered offers so AI can sharpen positioning and pricing."
            >
              <button type="button" className="btn btn-accent btn-sm" onClick={scrollToForm}>
                <Icon name="plus" size={14} />
                Create first offer
              </button>
            </EmptyState>
          )}
        </section>

        <div className="offers-grid-2">
          <section
            ref={formRef}
            className="card offers-card offers-form-card"
            id="offers-create"
          >
            <OfferCardHeader
              icon="plus"
              title="Create new offer"
              hint="Name, ICP, outcome, and price — keep promises specific"
            />
            <div className="offers-form-stack">
              <label className="offers-field">
                <span className="label">Offer name</span>
                <input
                  className="input"
                  placeholder="e.g. Clinic Growth Sprint"
                  value={form.name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, name: e.target.value }))
                  }
                />
              </label>
              <div className="offers-form-row-2">
                <label className="offers-field">
                  <span className="label">Price (USD)</span>
                  <input
                    className="input"
                    type="number"
                    min="0"
                    placeholder="1500"
                    value={form.price}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, price: e.target.value }))
                    }
                  />
                </label>
                <CustomSelect
                  label="Billing type"
                  value={form.type}
                  onChange={(v) => setForm((f) => ({ ...f, type: v }))}
                  options={OFFER_TYPE_OPTIONS}
                />
              </div>
              <label className="offers-field">
                <span className="label">Who it&apos;s for (ICP)</span>
                <textarea
                  className="input"
                  rows={2}
                  placeholder="Private clinic owners with 5–20 staff…"
                  value={form.who}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, who: e.target.value }))
                  }
                />
              </label>
              <label className="offers-field">
                <span className="label">Key outcome / promise</span>
                <textarea
                  className="input"
                  rows={3}
                  placeholder="Book 30 more patients per month using our digital intake system…"
                  value={form.outcome}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, outcome: e.target.value }))
                  }
                />
              </label>
              <button
                type="button"
                className="btn btn-accent offers-add-btn"
                onClick={handleAdd}
              >
                <Icon name="plus" size={16} />
                Add offer
              </button>
            </div>
          </section>

          <section className="card offers-card offers-ai-card">
            <OfferCardHeader
              icon="sparkles"
              title="AI positioning coach"
              hint="Strengths, weak spots, and pricing perspective"
            />
            {!ai.active && !ai.loading && (
              <div className="offers-ai-placeholder">
                <Icon name="sparkles" size={20} />
                <p>
                  Add your offers, then run AI refine for direct feedback on
                  which package to lead with and how to sharpen promises.
                </p>
                <button
                  type="button"
                  className="btn btn-ai btn-sm"
                  onClick={aiRefineOffer}
                  disabled={!state.offers.length || ai.loading}
                >
                  <Icon name="sparkles" size={14} />
                  Run analysis
                </button>
              </div>
            )}
            {(ai.active || ai.loading) && (
              <div className="offers-ai-output">
                <AiResponseBox
                  label="AI positioning advice"
                  content={ai.content}
                  loading={ai.loading}
                  active={ai.active || ai.loading}
                />
                {ai.content && !ai.loading && (
                  <button
                    type="button"
                    className="btn btn-sm offers-copy-btn"
                    onClick={copyAdvice}
                  >
                    <Icon name="copy" size={14} />
                    Copy advice
                  </button>
                )}
              </div>
            )}
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={deleteIndex != null}
        title="Remove this offer?"
        message="It will be removed from your offer stack."
        confirmLabel="Remove"
        danger
        onConfirm={() => {
          if (deleteIndex != null) removeOffer(deleteIndex);
          setDeleteIndex(null);
          showToast('success', 'Removed', 'Offer deleted.');
        }}
        onCancel={() => setDeleteIndex(null)}
      />
    </>
  );
}
