import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Icon from './Icon';

export default function CustomSelect({
  value,
  onChange,
  options = [],
  placeholder = 'Select…',
  label,
  disabled = false,
  className = '',
  size = 'md',
}) {
  const [open, setOpen] = useState(false);
  const [highlightIndex, setHighlightIndex] = useState(-1);
  const rootRef = useRef(null);
  const listRef = useRef(null);
  const triggerId = useId();

  const normalizedOptions = useMemo(
    () =>
      options.filter((o) => o != null && o.value != null && o.value !== ''),
    [options]
  );
  const selected = normalizedOptions.find((o) => o.value === value);
  const displayLabel = selected?.label ?? placeholder;

  useEffect(() => {
    if (!open) return undefined;

    const onDocClick = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };

    // Defer so the opening click does not immediately close the menu.
    const timerId = window.setTimeout(() => {
      document.addEventListener('click', onDocClick, true);
    }, 0);

    return () => {
      window.clearTimeout(timerId);
      document.removeEventListener('click', onDocClick, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      setHighlightIndex(-1);
      return;
    }
    const idx = normalizedOptions.findIndex((o) => o.value === value);
    setHighlightIndex(idx >= 0 ? idx : 0);
  }, [open, normalizedOptions, value]);

  useEffect(() => {
    if (!open || highlightIndex < 0 || !listRef.current) return;
    const optionButtons = listRef.current.querySelectorAll(
      '.custom-select-option'
    );
    optionButtons[highlightIndex]?.scrollIntoView({ block: 'nearest' });
  }, [highlightIndex, open]);

  const selectOption = (optValue) => {
    onChange(optValue);
    setOpen(false);
  };

  const onTriggerKeyDown = (e) => {
    if (disabled) return;

    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (open && highlightIndex >= 0) {
        selectOption(normalizedOptions[highlightIndex].value);
      } else {
        setOpen((v) => !v);
      }
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setHighlightIndex((i) => Math.min(i + 1, normalizedOptions.length - 1));
      return;
    }

    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      setHighlightIndex((i) => Math.max(i - 1, 0));
      return;
    }

    if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div
      ref={rootRef}
      className={[
        'custom-select',
        `custom-select-${size}`,
        className,
        disabled && 'is-disabled',
        open && 'is-open',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {label && (
        <span className="label" id={`${triggerId}-label`}>
          {label}
        </span>
      )}

      <button
        type="button"
        id={triggerId}
        className="custom-select-trigger"
        onClick={(e) => {
          e.stopPropagation();
          if (!disabled) setOpen((v) => !v);
        }}
        onKeyDown={onTriggerKeyDown}
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-labelledby={label ? `${triggerId}-label` : undefined}
      >
        <span
          className={`custom-select-value ${!selected ? 'is-placeholder' : ''}`}
        >
          {displayLabel}
        </span>
        <Icon
          name="chevron-down"
          size={16}
          className={`custom-select-chevron ${open ? 'is-open' : ''}`}
        />
      </button>

      {open && (
        <ul
          ref={listRef}
          className="custom-select-menu"
          role="listbox"
          aria-activedescendant={
            highlightIndex >= 0 ? `${triggerId}-opt-${highlightIndex}` : undefined
          }
        >
          {normalizedOptions.length === 0 ? (
            <li className="custom-select-empty" role="presentation">
              No options
            </li>
          ) : null}
          {normalizedOptions.map((opt, index) => {
            const isSelected = opt.value === value;
            const isHighlighted = index === highlightIndex;
            return (
              <li key={String(opt.value)} role="presentation">
                <button
                  type="button"
                  id={`${triggerId}-opt-${index}`}
                  role="option"
                  aria-selected={isSelected}
                  className={[
                    'custom-select-option',
                    isSelected && 'is-selected',
                    isHighlighted && 'is-highlighted',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onMouseEnter={() => setHighlightIndex(index)}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    selectOption(opt.value);
                  }}
                >
                  <span>{opt.label}</span>
                  {isSelected && (
                    <Icon name="check" size={14} className="custom-select-check" />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
