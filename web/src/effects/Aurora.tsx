/**
 * 极光背景（参考 React Bits · Aurora）
 * 三团缓慢漂移的色光叠加，纯 CSS 动画，不占用主线程。
 */
export function Aurora({ className = '' }: { className?: string }) {
  return (
    <div className={`aurora ${className}`} aria-hidden="true">
      {/*
        性能要点：
        - 模糊半径收小（36px），模糊层本身不做动画
        - 动画只位移外层 div 的 translate3d，走 GPU 合成器
        - 加 contain:paint 把重绘限制在区域内
      */}
      <div className="aurora-layer layer-1"><span className="aurora-blob b1" /></div>
      <div className="aurora-layer layer-2"><span className="aurora-blob b2" /></div>
      <div className="aurora-layer layer-3"><span className="aurora-blob b3" /></div>
      <span className="aurora-grain" />
    </div>
  );
}