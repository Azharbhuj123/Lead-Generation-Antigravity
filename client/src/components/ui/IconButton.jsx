import Icon from './Icon';

export default function IconButton({
  icon,
  label,
  onClick,
  variant = '',
  disabled = false,
  type = 'button',
}) {
  return (
    <button
      type={type}
      className={`btn btn-sm btn-icon-only ${variant}`.trim()}
      onClick={onClick}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <Icon name={icon} size={16} />
    </button>
  );
}
