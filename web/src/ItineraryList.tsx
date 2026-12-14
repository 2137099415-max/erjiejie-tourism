import type { Day } from './types';

interface Props {
  days: Day[];
}

/** 分日行程列表 */
export function ItineraryList({ days }: Props) {
  if (!days.length) {
    return <div className="empty-tip">暂无行程</div>;
  }

  return (
    <ul className="day-list">
      {days.map((day, idx) => (
        <li className="day-item" key={`${day.day}-${idx}`} style={{ animationDelay: `${idx * 60}ms` }}>
          <div className="day-item-top">
            <span className="day-label">第 {day.day} 天</span>
            <span className="day-title">{day.theme}</span>
          </div>
          {day.slots.map((slot, si) => (
            <div className="slot" key={si}>
              <span className="slot-time">{slot.time}</span>
              <span className="slot-main">
                {slot.name ? (
                  <>
                    <span className="slot-name">{slot.name}</span>
                    {(slot.area || slot.addr) && (
                      <span className="slot-meta">{[slot.area, slot.addr].filter(Boolean).join(' · ')}</span>
                    )}
                    {slot.tip && <span className="slot-tip">{slot.tip}</span>}
                  </>
                ) : (
                  <span>{slot.text}</span>
                )}
              </span>
            </div>
          ))}
        </li>
      ))}
    </ul>
  );
}