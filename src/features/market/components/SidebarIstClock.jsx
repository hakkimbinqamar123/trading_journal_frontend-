import { memo, useEffect, useState } from 'react';
import { getMarketStatus } from '../utils/indianMarket.js';

const SidebarIstClock = memo(function SidebarIstClock({ onOpenMarket }) {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const market = getMarketStatus(now);

  return (
    <button
      type="button"
      className="sidebar-ist-card"
      onClick={onOpenMarket}
      title="Open NSE/BSE Market Calendar"
    >
      <div className="sidebar-ist-top">
        <strong>{market.ist.timeLabel}</strong>
        <span className={`mkt-pill ${market.tone}`}>{market.status}</span>
      </div>
      <div className="muted small-txt">{market.ist.fullDateLabel}</div>
      {market.holiday && (
        <div className="small-txt loss" style={{ marginTop: '2px' }}>
          Holiday: {market.holiday.name}
        </div>
      )}
    </button>
  );
});

export default SidebarIstClock;
