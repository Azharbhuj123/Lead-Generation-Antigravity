import { useMemo, useState } from 'react';
import Badge from '../Badge';
import ConfirmDialog from '../leads/ConfirmDialog';
import OfferFormModal from '../offers/OfferFormModal';
import OfferViewModal from '../offers/OfferViewModal';
import AlertBanner from '../ui/AlertBanner';
import EmptyState from '../ui/EmptyState';
import Icon from '../ui/Icon';
import PageHeader from '../ui/PageHeader';
import { OffersPageSkeleton } from '../ui/PageSkeleton';
import Spinner from '../ui/Spinner';
import { useApp } from '../../context/AppContext';
import { TAB_PAGE_META, TAB_PAGE_TITLES } from '../../utils/pageTitle';
import { formatValue } from '../../utils/helpers';

const OFFERS_META = TAB_PAGE_META.offers;

const EMPTY_FORM = {
  name: '',
  price: '',
  type: 'One-time',
  who: '',
  outcome: '',
  featured: false,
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

function OfferCard({ offer, index, onView, onEdit, onRemove }) {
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
      </div>

      <button
        type="button"
        className="offers-offer-body-btn"
        onClick={onView}
      >
        <h3 className="offers-offer-name">{offer.name}</h3>
        <p className="offers-offer-icp">
          <Icon name="users" size={14} />
          <span>{offer.who}</span>
        </p>
        <p className="offers-offer-promise">{offer.outcome}</p>
      </button>

      <div className="offers-offer-footer">
        <Badge variant="gray">{offer.type}</Badge>
        <span className="offers-offer-price">{formatValue(offer.price)}</span>
      </div>

      <div className="offers-offer-actions">
        <button type="button" className="btn btn-ghost btn-sm" onClick={onView}>
          <Icon name="eye" size={14} />
          View
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onEdit}>
          <Icon name="pencil" size={14} />
          Edit
        </button>
        <button
          type="button"
          className="btn btn-ghost btn-sm btn-danger-text"
          onClick={onRemove}
        >
          <Icon name="trash" size={14} />
          Delete
        </button>
      </div>
    </article>
  );
}

export default function OffersPanel() {
  const { state, addOffer, removeOffer, editOffer, runAi, leadsLoading } = useApp();

  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formModal, setFormModal] = useState(null);
  const [viewOffer, setViewOffer] = useState(null);
  const [saving, setSaving] = useState(false);
  const [aiLoading, setAiLoading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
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

  const openCreateModal = () => {
    setForm({ ...EMPTY_FORM });
    setFormError(null);
    setFormModal('create');
  };

  const openEditModal = (offer) => {
    setViewOffer(null);
    setForm({
      name: offer.name,
      price: String(offer.price ?? ''),
      type: offer.type,
      who: offer.who,
      outcome: offer.outcome,
      featured: offer.featured,
    });
    setFormError(null);
    setFormModal({ mode: 'edit', id: offer.id });
  };

  const closeFormModal = () => {
    if (saving) return;
    setFormModal(null);
    setFormError(null);
  };

  const handleFormSubmit = async () => {
    setFormError(null);
    if (!form.name.trim()) {
      setFormError('Offer name is required.');
      return;
    }

    const payload = {
      name: form.name.trim(),
      who: form.who.trim() || '—',
      outcome: form.outcome.trim() || '—',
      price: Number(form.price) || 0,
      type: form.type,
      featured: Boolean(form.featured),
    };

    const isEdit = formModal?.mode === 'edit';
    setSaving(true);
    try {
      if (isEdit) {
        await editOffer(formModal.id, payload);
        showToast('success', 'Offer updated', `${payload.name} saved.`);
      } else {
        await addOffer(payload);
        showToast('success', 'Offer created', `${payload.name} added to your stack.`);
      }
      setFormModal(null);
      setForm({ ...EMPTY_FORM });
    } catch (e) {
      setFormError(e.message || 'Could not save offer.');
    } finally {
      setSaving(false);
    }
  };

  const aiRefineOffer = async () => {
    setFormError(null);
    if (!state.offers.length) {
      showToast(
        'warning',
        'Add an offer first',
        'Create at least one package before running AI positioning.'
      );
      return;
    }
    setAiLoading(true);
    try {
      await runAi('offer_positioning');
      showToast('success', 'Analysis ready', 'Review positioning advice in the modal.');
    } catch (e) {
      showToast('error', 'Analysis failed', e.message || 'Check Settings → AI agent.');
    } finally {
      setAiLoading(false);
    }
  };

  const formModalOpen = formModal === 'create' || formModal?.mode === 'edit';
  const formModalMode = formModal?.mode === 'edit' ? 'edit' : 'create';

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
            <button type="button" className="btn btn-accent" onClick={openCreateModal}>
              <Icon name="plus" size={16} />
              New offer
            </button>
            <button
              type="button"
              className="btn btn-ai"
              onClick={aiRefineOffer}
              disabled={aiLoading || !state.offers.length}
            >
              {aiLoading ? (
                <Spinner size="sm" />
              ) : (
                <Icon name="sparkles" size={16} />
              )}
              {aiLoading ? 'Analysing…' : 'AI positioning'}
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

        {leadsLoading ? (
          <OffersPageSkeleton />
        ) : (
          <>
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
                <span
                  className="offers-stat-icon offers-stat-icon--green"
                  aria-hidden="true"
                >
                  <Icon name="star" size={18} />
                </span>
                <div>
                  <span className="offers-stat-label">Flagship</span>
                  <span className="offers-stat-value">{offerStats.flagship}</span>
                </div>
              </div>
              <div className="offers-stat">
                <span
                  className="offers-stat-icon offers-stat-icon--blue"
                  aria-hidden="true"
                >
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

            <div className="offers-main-layout">
              <section className="card offers-card offers-stack-card">
                <OfferCardHeader
                  icon="package"
                  title="Your offer stack"
                  hint={
                    state.offers.length
                      ? `${state.offers.length} package${state.offers.length === 1 ? '' : 's'} · click a card to view details`
                      : 'Packages you sell — create one to start positioning'
                  }
                  action={
                    <button
                      type="button"
                      className="btn btn-sm btn-accent"
                      onClick={openCreateModal}
                    >
                      <Icon name="plus" size={14} />
                      Add offer
                    </button>
                  }
                />
                {state.offers.length ? (
                  <div className="offers-grid">
                    {state.offers.map((o, i) => (
                      <OfferCard
                        key={o.id ?? i}
                        offer={o}
                        index={i}
                        onView={() => setViewOffer(o)}
                        onEdit={() => openEditModal(o)}
                        onRemove={() => setDeleteId(o.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <EmptyState
                    iconName="package"
                    title="No offers yet"
                    description="Define your flagship package and any tiers so AI can sharpen positioning and pricing."
                  >
                    <button
                      type="button"
                      className="btn btn-accent btn-sm"
                      onClick={openCreateModal}
                    >
                      <Icon name="plus" size={14} />
                      Create first offer
                    </button>
                  </EmptyState>
                )}
              </section>

              <section className="card offers-card offers-ai-card">
                <OfferCardHeader
                  icon="sparkles"
                  title="AI positioning coach"
                  hint="Strengths, gaps, and which offer to lead with"
                />
                <div className="offers-ai-panel">
                  <div className="offers-ai-panel-icon" aria-hidden="true">
                    <Icon name="sparkles" size={22} />
                  </div>
                  <p>
                    Once your stack has packages, run AI positioning for direct
                    feedback on pricing, promise clarity, and which offer to
                    feature first.
                  </p>
                  <ul className="offers-ai-tips">
                    <li>Compare flagship vs. entry-tier positioning</li>
                    <li>Spot weak or overlapping promises</li>
                    <li>Get suggestions before sales calls</li>
                  </ul>
                  <button
                    type="button"
                    className="btn btn-ai"
                    onClick={aiRefineOffer}
                    disabled={!state.offers.length || aiLoading}
                  >
                    {aiLoading ? (
                      <Spinner size="sm" />
                    ) : (
                      <Icon name="sparkles" size={16} />
                    )}
                    {aiLoading ? 'Analysing stack…' : 'Run AI analysis'}
                  </button>
                </div>
              </section>
            </div>
          </>
        )}
      </div>

      <OfferFormModal
        open={formModalOpen}
        mode={formModalMode}
        form={form}
        onChange={setForm}
        onSubmit={handleFormSubmit}
        onClose={closeFormModal}
        saving={saving}
        error={formError}
      />

      <OfferViewModal
        open={viewOffer != null}
        offer={viewOffer}
        onClose={() => setViewOffer(null)}
        onEdit={() => openEditModal(viewOffer)}
        onDelete={() => {
          setDeleteId(viewOffer.id);
          setViewOffer(null);
        }}
      />

      <ConfirmDialog
        open={deleteId != null}
        title="Remove this offer?"
        message="It will be permanently removed from your offer stack."
        confirmLabel="Remove"
        danger
        onConfirm={async () => {
          if (deleteId != null) await removeOffer(deleteId);
          setDeleteId(null);
          showToast('success', 'Removed', 'Offer deleted.');
        }}
        onCancel={() => setDeleteId(null)}
      />
    </>
  );
}
