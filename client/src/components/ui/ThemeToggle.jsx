import Icon from './Icon';
import { useTheme } from '../../context/ThemeContext';

export default function ThemeToggle({ className = '' }) {
  const { setTheme, isDark } = useTheme();

  return (
    <div
      className={`theme-toggle ${className}`.trim()}
      role="group"
      aria-label="Color theme"
    >
      <button
        type="button"
        className={`theme-toggle-btn ${isDark ? 'is-active' : ''}`}
        onClick={() => setTheme('dark')}
        aria-pressed={isDark}
      >
        <Icon name="moon" size={14} />
        Dark
      </button>
      <button
        type="button"
        className={`theme-toggle-btn ${!isDark ? 'is-active' : ''}`}
        onClick={() => setTheme('light')}
        aria-pressed={!isDark}
      >
        <Icon name="sun" size={14} />
        Light
      </button>
    </div>
  );
}
