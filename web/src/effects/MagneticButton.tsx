import { useRef, type ReactNode } from 'react';

/**
 * 磁吸按钮（参考 React Bits · Specular Button / Uiverse 按钮效果）
 *
 * 丝滑要点：
 * 1. rAF 节流 + 缓动跟随，高光移动有拖尾感而不是硬跳；
 * 2. 按下即时响应（90ms），回弹用弹性曲线；
 * 3. 用 transform 合成层，不触发重排。
 */
export function MagneticButton({
  children,
  onClick,
  disabled,
  variant = 'primary',
  size = 'md',
  loading,
  className = '',
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  className?: string;
  type?: 'button' | 'submit';
}) {
  const btnRef = useRef<HTMLButtonElement>(null);
  const raf = useRef<number | null>(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const active = useRef(false);

  const loop = () => {
    const el = btnRef.current;
    if (!el) {
      raf.current = null;
      return;
    }
    current.current.x += (target.current.x - current.current.x) * 0.3;
    current.current.y += (target.current.y - current.current.y) * 0.3;
    el.style.setProperty('--bx', `${current.current.x.toFixed(1)}px`);
    el.style.setProperty('--by', `${current.current.y.toFixed(1)}px`);

    const done =
      Math.abs(target.current.x - current.current.x) < 0.4 &&
      Math.abs(target.current.y - current.current.y) < 0.4;

    if (done && !active.current) {
      raf.current = null;
      return;
    }
    raf.current = requestAnimationFrame(loop);
  };

  const onMove = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    target.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!active.current) {
      active.current = true;
      current.current = { ...target.current };
    }
    if (raf.current == null) raf.current = requestAnimationFrame(loop);
  };

  const onLeave = () => {
    active.current = false;
    if (raf.current == null) raf.current = requestAnimationFrame(loop);
  };

  return (
    <button
      ref={btnRef}
      type={type}
      className={`mbtn mbtn-${variant} mbtn-${size} ${loading ? 'is-loading' : ''} ${className}`}
      onClick={onClick}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      disabled={disabled || loading}
    >
      <span className="mbtn-glow" aria-hidden="true" />
      <span className="mbtn-label">
        {loading && <span className="mbtn-spinner" aria-hidden="true" />}
        {children}
      </span>
    </button>
  );
}