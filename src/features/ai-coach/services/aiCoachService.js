import { formatMoney, httpClient, requestRaw } from '../../../shared';

export const CHAT_SUGGESTIONS = [
  'Summarize my profit & loss',
  'What is my best and worst setup?',
  'Where am I losing money?',
  'Check my emotional patterns',
];

export function buildLocalJournalSnapshot(data, currency) {
  if (!data?.overall) return 'No trade data loaded yet.';
  const o = data.overall;
  const lines = [
    `### Local Journal Snapshot`,
    `- **Net P&L:** ${formatMoney(o.total_pnl, currency)} across **${o.closed_trades}** closed trades (${o.open_trades} open)`,
    `- **Record:** ${o.wins}W / ${o.losses}L / ${o.breakevens}BE (${o.win_rate === null ? '–' : `${o.win_rate}%`} win rate)`,
    `- **Max Drawn Profit:** ${formatMoney(o.max_drawn_profit ?? 0, currency)} · **Max Drawdown:** ${formatMoney(o.max_drawdown ? -o.max_drawdown : 0, currency)}`,
  ];
  if (o.best_trade) {
    lines.push(`- **Best Trade:** ${o.best_trade.symbol} (${formatMoney(o.best_trade.pnl, currency)})`);
  }
  if (o.worst_trade) {
    lines.push(`- **Worst Trade:** ${o.worst_trade.symbol} (${formatMoney(o.worst_trade.pnl, currency)})`);
  }
  if (data.bySetup?.length) {
    const top = data.bySetup[0];
    const bottom = data.bySetup[data.bySetup.length - 1];
    lines.push(`- **Top Setup:** ${top.setup} (${formatMoney(top.total_pnl, currency)}, ${top.win_rate ?? 0}% WR)`);
    if (bottom && bottom.setup !== top.setup) {
      lines.push(`- **Weakest Setup:** ${bottom.setup} (${formatMoney(bottom.total_pnl, currency)}, ${bottom.win_rate ?? 0}% WR)`);
    }
  }
  return lines.join('\n');
}

export const aiCoachService = {
  sendChat: (payload) => httpClient.post('/api/trades/chat', payload),
  streamChat: async (payload, { onDelta, signal } = {}) => {
    const res = await requestRaw('/api/trades/chat/stream', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('text/event-stream') || !res.body) {
      const json = await res.json();
      if (json.reply) onDelta?.(json.reply);
      return json;
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = '';
    let full = '';
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const frames = buf.split('\n\n');
      buf = frames.pop() || '';
      for (const frame of frames) {
        for (const line of frame.split('\n')) {
          if (!line.startsWith('data:')) continue;
          const raw = line.slice(5).trim();
          if (!raw) continue;
          let evt;
          try {
            evt = JSON.parse(raw);
          } catch {
            continue;
          }
          if (evt.error) throw new Error(evt.error);
          if (evt.delta) {
            full += evt.delta;
            onDelta?.(evt.delta, full);
          }
          if (evt.done && evt.reply) {
            full = evt.reply;
          }
        }
      }
    }
    return { reply: full };
  },
};
