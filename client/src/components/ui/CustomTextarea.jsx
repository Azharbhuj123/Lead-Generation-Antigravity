import { useId, useState } from 'react';

export default function CustomTextarea({
  value,
  onChange,
  label,
  placeholder = '',
  rows = 3,
  minRows,
  maxLength,
  hint,
  disabled = false,
  resize = 'vertical',
  className = '',
  size = 'md',
  id: idProp,
  name,
  autoFocus = false,
}) {
  const generatedId = useId();
  const fieldId = idProp ?? generatedId;
  const [focused, setFocused] = useState(false);

  const rowCount = minRows ?? rows;
  const length = typeof value === 'string' ? value.length : 0;
  const nearLimit = maxLength && length >= maxLength * 0.9;

  return (
    <div
      className={[
        'custom-textarea',
        `custom-textarea-${size}`,
        `custom-textarea-resize-${resize}`,
        className,
        disabled && 'is-disabled',
        focused && 'is-focused',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {label && (
        <label className="label" htmlFor={fieldId}>
          {label}
        </label>
      )}

      <div className="custom-textarea-shell">
        <textarea
          id={fieldId}
          name={name}
          className="custom-textarea-field"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          rows={rowCount}
          maxLength={maxLength}
          disabled={disabled}
          autoFocus={autoFocus}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          aria-describedby={
            hint || maxLength ? `${fieldId}-meta` : undefined
          }
        />
      </div>

      {(hint || maxLength) && (
        <div className="custom-textarea-meta" id={`${fieldId}-meta`}>
          {hint && <span className="custom-textarea-hint">{hint}</span>}
          {maxLength && (
            <span
              className={`custom-textarea-count ${nearLimit ? 'is-near-limit' : ''}`}
            >
              {length} / {maxLength}
            </span>
          )}
        </div>
      )}
    </div>
  );
}
