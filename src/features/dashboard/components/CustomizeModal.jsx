import {
  ACCENTS,
  CURRENCIES,
  KPI_CATALOG,
  LAYOUT_PRESETS,
  MAX_WIDGET_HEIGHT,
  MIN_WIDGET_HEIGHT,
  WIDGET_HEIGHT_OPTIONS,
  WIDGET_META_BY_ID,
  WIDGET_SPAN_OPTIONS,
  applyPresetToConfig,
  getDefaultConfig,
  moveWidgetInConfig,
  setWidgetHeightInConfig,
  setWidgetSpanInConfig,
  toggleKpiInConfig,
  toggleWidgetInConfig,
} from '../services/dashboardService.js';

export default function CustomizeModal({ config, onChange, onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label="Customize dashboard">
      <div className="drawer" onClick={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div>
            <h2>Customize Dashboard</h2>
            <p className="muted small-txt">Changes save automatically to this browser.</p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">✕</button>
        </header>

        <div className="drawer-body">
          <section className="cust-sec">
            <h3>Layout Presets</h3>
            <div className="preset-grid">
              {Object.entries(LAYOUT_PRESETS).map(([key, preset]) => (
                <button
                  key={key}
                  type="button"
                  className="btn preset-btn"
                  onClick={() => onChange((prev) => applyPresetToConfig(prev, key))}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </section>

          <section className="cust-sec">
            <h3>Appearance &amp; Currency</h3>
            <div className="cust-row">
              <label>
                Currency
                <select
                  value={config.currency}
                  onChange={(e) => onChange((p) => ({ ...p, currency: e.target.value }))}
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
              </label>

              <label>
                Theme
                <select
                  value={config.theme}
                  onChange={(e) => onChange((p) => ({ ...p, theme: e.target.value }))}
                >
                  <option value="auto">System Default</option>
                  <option value="light">Light</option>
                  <option value="dark">Dark</option>
                </select>
              </label>

              <label>
                Density
                <select
                  value={config.density}
                  onChange={(e) => onChange((p) => ({ ...p, density: e.target.value }))}
                >
                  <option value="comfortable">Comfortable</option>
                  <option value="compact">Compact</option>
                </select>
              </label>
            </div>

            <div className="accent-row">
              <span className="small-label">Accent color</span>
              <div className="accent-swatches">
                {ACCENTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    className={`swatch ${config.accent === a.id ? 'on' : ''}`}
                    style={{ background: a.light }}
                    onClick={() => onChange((p) => ({ ...p, accent: a.id }))}
                    title={a.label}
                    aria-label={a.label}
                  />
                ))}
              </div>
            </div>
          </section>

          <section className="cust-sec">
            <h3>Widgets ({config.widgets.filter((w) => w.visible).length} active)</h3>
            <ul className="cust-widget-list">
              {config.widgets.map((w, idx) => {
                const meta = WIDGET_META_BY_ID[w.id];
                if (!meta) return null;
                return (
                  <li key={w.id} className={`cust-widget-item ${w.visible ? '' : 'off'}`}>
                    <label className="cust-check">
                      <input
                        type="checkbox"
                        checked={w.visible}
                        onChange={() => onChange((p) => toggleWidgetInConfig(p, w.id))}
                      />
                      <div>
                        <strong>{meta.title}</strong>
                        <div className="muted small-txt">{meta.description}</div>
                      </div>
                    </label>
                    <div className="cust-controls cust-controls-wrap">
                      <div className="cust-size-row">
                        <span className="muted small-txt">W:</span>
                        <div className="seg seg-xs">
                          {WIDGET_SPAN_OPTIONS.map((opt) => (
                            <button
                              key={opt.value}
                              type="button"
                              className={w.span === opt.value ? 'seg-btn on' : 'seg-btn'}
                              onClick={() => onChange((p) => setWidgetSpanInConfig(p, w.id, opt.value))}
                              disabled={!w.visible}
                              title={opt.title}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === 0}
                          onClick={() => onChange((p) => moveWidgetInConfig(p, idx, -1))}
                          aria-label={`Move ${meta.title} up`}
                        >
                          ↑
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          disabled={idx === config.widgets.length - 1}
                          onClick={() => onChange((p) => moveWidgetInConfig(p, idx, 1))}
                          aria-label={`Move ${meta.title} down`}
                        >
                          ↓
                        </button>
                      </div>
                      <div className="cust-size-row">
                        <span className="muted small-txt">H:</span>
                        <div className="seg seg-xs">
                          {WIDGET_HEIGHT_OPTIONS.map((opt) => (
                            <button
                              key={String(opt.value)}
                              type="button"
                              className={(w.height ?? null) === opt.value ? 'seg-btn on' : 'seg-btn'}
                              onClick={() => onChange((p) => setWidgetHeightInConfig(p, w.id, opt.value))}
                              disabled={!w.visible}
                              title={opt.value ? `Height: ${opt.value}px` : 'Auto height'}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                        <input
                          type="number"
                          className="height-px-input"
                          min={MIN_WIDGET_HEIGHT}
                          max={MAX_WIDGET_HEIGHT}
                          step={10}
                          value={w.height ?? ''}
                          placeholder="Auto"
                          disabled={!w.visible}
                          onChange={(e) => {
                            const raw = e.target.value;
                            onChange((p) =>
                              setWidgetHeightInConfig(p, w.id, raw === '' ? null : Number(raw))
                            );
                          }}
                          aria-label={`${meta.title} height in px`}
                        />
                        <span className="muted small-txt">px</span>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="cust-sec">
            <h3>KPI Summary Cards</h3>
            <div className="kpi-check-grid">
              {KPI_CATALOG.map((k) => (
                <label key={k.id} className="kpi-check">
                  <input
                    type="checkbox"
                    checked={config.enabledKpis.includes(k.id)}
                    onChange={() => onChange((p) => toggleKpiInConfig(p, k.id))}
                  />
                  <span>{k.label}</span>
                </label>
              ))}
            </div>
          </section>
        </div>

        <footer className="drawer-foot">
          <button type="button" className="btn danger" onClick={() => onChange(getDefaultConfig())}>
            Reset to Default
          </button>
          <button type="button" className="btn primary" onClick={onClose}>Done</button>
        </footer>
      </div>
    </div>
  );
}
