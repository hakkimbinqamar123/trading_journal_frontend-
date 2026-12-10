import { useEffect, useState } from 'react';
import {
  checkTradingDate,
  getHolidaysByYear,
  getMarketStatus,
  getUpcomingHolidays,
} from '../../core/indianMarket.js';

export default function MarketCalendar() {
  const [now, setNow] = useState(() => new Date());
  const [year, setYear] = useState(() => getMarketStatus().ist.year >= 2026 ? 2026 : 2025);
  const [checkDate, setCheckDate] = useState(() => getMarketStatus().ist.isoDate);

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const market = getMarketStatus(now);
  const dateInfo = checkTradingDate(checkDate);
  const holidays = getHolidaysByYear(year);
  const upcoming = getUpcomingHolidays(market.ist.isoDate, 4);

  return (
    <div className="market-page">
      <div className="dash-toolbar">
        <div>
          <h1 style={{ marginBottom: '2px' }}>NSE &amp; BSE Market Calendar (IST)</h1>
          <p className="muted small-txt" style={{ margin: 0 }}>
            Live Indian Standard Time, equity session timings, and official NSE/BSE trading holidays.
          </p>
        </div>
      </div>

      <div className="dash-grid" style={{ marginBottom: '16px' }}>
        <section className="widget span-2">
          <header className="widget-head">
            <div className="widget-title"><h2>Live Indian Market Clock (IST)</h2></div>
            <span className={`mkt-pill ${market.tone}`}>{market.status}</span>
          </header>
          <div className="widget-body">
            <div className="ist-clock-box">
              <div>
                <div className="ist-time">{market.ist.timeLabel}</div>
                <div className="ist-date">{market.ist.fullDateLabel}</div>
              </div>
              <div className="ist-sessions">
                <div className="sec-row"><span>Pre-Open</span><strong>09:00 – 09:15 IST</strong></div>
                <div className="sec-row"><span>Normal Market (NSE / BSE)</span><strong>09:15 – 15:30 IST</strong></div>
                <div className="sec-row"><span>Post-Close</span><strong>15:30 – 16:00 IST</strong></div>
              </div>
            </div>
            <p className="muted small-txt" style={{ margin: '10px 0 0' }}>{market.label}</p>
          </div>
        </section>

        <section className="widget span-1">
          <header className="widget-head">
            <div className="widget-title"><h2>Check Any Date</h2></div>
          </header>
          <div className="widget-body">
            <label className="small-label" style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
              Select date
              <input
                type="date"
                value={checkDate}
                onChange={(e) => setCheckDate(e.target.value)}
              />
            </label>
            {dateInfo && (
              <div className={`date-check-result ${dateInfo.isOpenDay ? 'open' : 'closed'}`}>
                <strong>{dateInfo.isOpenDay ? 'Market Trading Day' : 'Market Closed'}</strong>
                <span>{dateInfo.label}</span>
              </div>
            )}

            <div style={{ marginTop: '14px' }}>
              <span className="small-label muted">Next Upcoming Holidays</span>
              <ul className="upcoming-list">
                {upcoming.length === 0 ? (
                  <li className="muted small-txt">No remaining holidays in calendar.</li>
                ) : (
                  upcoming.map((h) => (
                    <li key={h.date}>
                      <span>{h.name}</span>
                      <strong>{h.date}</strong>
                    </li>
                  ))
                )}
              </ul>
            </div>
          </div>
        </section>
      </div>

      <section className="panel" style={{ margin: 0 }}>
        <div className="panel-head">
          <h2>NSE &amp; BSE Equity Holidays ({year})</h2>
          <div className="seg seg-xs">
            {[2025, 2026].map((y) => (
              <button
                key={y}
                type="button"
                className={year === y ? 'seg-btn on' : 'seg-btn'}
                onClick={() => setYear(y)}
              >
                {y}
              </button>
            ))}
          </div>
        </div>

        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Date</th>
                <th>Day</th>
                <th>Holiday</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {holidays.map((h) => {
                const [yy, mm, dd] = h.date.split('-').map(Number);
                const dayName = new Date(Date.UTC(yy, mm - 1, dd)).toLocaleDateString('en-IN', {
                  weekday: 'long',
                  timeZone: 'UTC',
                });
                const isToday = h.date === market.ist.isoDate;
                const isPast = h.date < market.ist.isoDate;
                return (
                  <tr key={h.date} className={isToday ? 'row-highlight' : ''}>
                    <td><strong>{h.date}</strong></td>
                    <td>{dayName}</td>
                    <td>{h.name}</td>
                    <td>
                      <span className={`mkt-pill ${isToday ? 'holiday' : isPast ? 'closed' : 'pre'}`}>
                        {isToday ? 'Today · Holiday' : isPast ? 'Passed' : 'Upcoming'}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
