import { useEffect, useId, useRef } from 'react';
import Icon from './Icon';

export default function CustomCheckbox({
  checked = false,
  indeterminate = false,
  onChange,
  disabled = false,
  id: idProp,
  className = '',
  title,
  'aria-label': ariaLabel,
  children,
  onClick,
}) {
  const autoId = useId();
  const id = idProp || autoId;
  const inputRef = useRef(null);

  useEffect(() => {
    if (inputRef.current) {
      inputRef.current.indeterminate = Boolean(indeterminate);
    }
  }, [indeterminate]);

  return (
    <label
      htmlFor={id}
      className={`custom-checkbox${disabled ? ' is-disabled' : ''}${
        className ? ` ${className}` : ''
      }`}
      title={title}
      onClick={onClick}
    >
      <input
        ref={inputRef}
        id={id}
        type="checkbox"
        className="custom-checkbox-input"
        checked={checked}
        disabled={disabled}
        aria-label={children ? undefined : ariaLabel}
        onChange={(e) => onChange?.(e.target.checked, e)}
      />
      <span className="custom-checkbox-box" aria-hidden="true">
        {checked && !indeterminate && (
          <Icon name="check" size={12} />
        )}
        {indeterminate && <span className="custom-checkbox-indeterminate" />}
      </span>
      {children && (
        <span className="custom-checkbox-label">{children}</span>
      )}
    </label>
  );
}
