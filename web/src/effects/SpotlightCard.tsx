import { useRef, type ReactNode } from 'react';

/**
 * 聚光灯卡片（参考 React Bits · Spotlight Card）
 *
 * 丝滑要点：
 * 1. 用 rAF 节流，避免高频 mousemove 直接写样式造成的抖动；
 * 2. 光斑用两级插值（目标值 → 当前值）跟随，移动时有柔和的拖尾感；
 * 3. 鼠标离开后淡出，而不是瞬间消失。
 */
export function SpotlightCard({
  children,
  className = '',
  color = '14, 124, 107',
  radius = 260,
}: {
  children: ReactNode;
  className?: string;
  color?: string;
  radius?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const raf = useRef<number | null>(null);
  const target = useRef({ x: 0, y: 0 });
  const current = useRef({ x: 0, y: 0 });
  const active = useRef(false);

  const loop = () => {
    const el = ref.current;
    if (!el) {
      raf.current = null;
      return;
    }
    // 缓动跟随：每次靠近目标的 22%
    current.current.x += (target.current.x - current.current.x) * 0.22;
    current.current.y += (target.current.y - current.current.y) * 0.22;
    el.style.setProperty('--mx', `${current.current.x.toFixed(1)}px`);
    el.style.setProperty('--my', `${current.current.y.toFixed(1)}px`);

    const done =
      Math.abs(target.current.x - current.current.x) < 0.4 &&
      Math.abs(target.current.y - current.current.y) < 0.4;

    if (done && !active.current) {
      raf.current = null;
      return;
    }
    raf.current = requestAnimationFrame(loop);
  };

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    target.current = { x: e.clientX - r.left, y: e.clientY - r.top };
    if (!active.current) {
      active.current = true;
      // 首次进入直接定位，避免从左上角飞过来
      current.current = { ...target.current };
      el.style.setProperty('--mx', `${target.current.x}px`);
      el.style.setProperty('--my', `${target.current.y}px`);
    }
    if (raf.current == null) raf.current = requestAnimationFrame(loop);
  };

  const onLeave = () => {
    active.current = false;
    if (raf.current == null) raf.current = requestAnimationFrame(loop);
  };

  return (
    <div
      ref={ref}
      className={`spotlight-card ${className}`}
      onMouseMove={onMove}
      onMouseLeave={onLeave}
      style={
        {
          '--spot-color': color,
          '--spot-radius': `${radius}px`,
        } as React.CSSProperties
      }
    >
      {children}
    </div>
  );
}