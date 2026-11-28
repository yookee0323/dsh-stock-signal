/**
 * 买卖点 StockSignal — Client half (browser bundle: plain JS, no JSX, no build).
 *
 * Registers the sidebar icon (`sidebar.panellist`) and the board itself
 * (`main` keyed panel). All market data comes from this package's Host half
 * under /stock-signal/*, so the browser never reaches an upstream API.
 *
 * Chart convention: A-share colours (red = up, green = down). Signal markers
 * deliberately avoid red/green so they cannot be read as candles: B = brand,
 * S = warn.
 */
window.__ModuleLoader__.load({
	id: 'dsh-stock-signal',
	factory(require) {
		const React = require('react');
		const h = React.createElement;
		const { useState, useEffect, useRef, useMemo, useCallback } = React;

		const NS = 'stock-signal';
		const PKG = 'dsh-stock-signal';
		const PANEL_ID = 'stock-signal';
		const BASE = '/stock-signal';
		const LS_PREFS = 'sss.prefs.v1';
		const VISIBLE_BARS = 104;

		const zh = {
			'panel.title': '买卖点',
			'panel.hint': '经典技术指标（MA / MACD / KDJ / BOLL / 量价 / 背离）给出买入或卖出结论，A 股 · 港股 · 美股',
			'search.placeholder': '代码或名称，如 600519、腾讯、AAPL',
			'search.empty': '没有匹配的标的',
			'search.loading': '搜索中…',
			'period.day': '日线',
			'period.week': '周线',
			'period.month': '月线',
			'action.refresh': '刷新',
			'action.loading': '加载中…',
			'action.retry': '重试',
			'quick.title': '快速查看',
			'verdict.score': '评分',
			'verdict.counter': '反向',
			'section.plan': '操作区间',
			'section.chart': 'K 线与买卖点',
			'section.signals': '最近触发',
			'section.stats': '历史信号统计',
			'plan.zone.buy': '参考买区',
			'plan.zone.sell': '减仓区',
			'plan.zone.hold': '观察区间',
			'plan.stop.buy': '止损',
			'plan.stop.sell': '站回即失效',
			'plan.stop.hold': '下破即离场',
			'plan.target': '目标',
			'plan.support': '支撑',
			'plan.resistance': '压力',
			'signals.buy': '买点',
			'signals.sell': '卖点',
			'signals.barsAgo': '根前',
			'signals.valid': '仍有效',
			'signals.invalidated': '已被反向信号抵消',
			'signals.afterFrom': '此后',
			'signals.afterTo': '',
			'signals.metric': '做对为正',
			'stats.buy': '买点',
			'stats.sell': '卖点',
			'stats.count': '样本',
			'stats.win': '胜率',
			'stats.avg': '均值',
			'stats.horizon': '按信号后 {n} 根收盘计，做对为正',
			'stats.best': '最好',
			'stats.worst': '最差',
			'stats.empty': '样本不足，暂无统计',
			'chart.legend': '红涨绿跌 · B 买点 · S 卖点',
			'chart.moving': '均线',
			'chart.empty': '暂无 K 线',
			'chart.volume': '成交量',
			'chart.close': '收盘',
			'indicator.title': '当前指标',
			'caveat.prefix': '注意',
			'error.title': '查询失败',
			'crash.prefix': '面板渲染异常：',
			'crash.hint': '（把这条消息发给我即可修复；其它面板不受影响）',
			'footer.disclaimer': '延时收盘数据，仅供技术面参考，不构成投资建议。',
			'footer.hfq': '后复权（长历史前复权失真）',
			'meta.updated': '更新于',
			'meta.cached': '缓存',
			'meta.fresh': '实时抓取',
			'meta.bars': '根',
		};

		const en = {
			'panel.title': 'Buy / Sell',
			'panel.hint': 'Classic technical signals (MA / MACD / KDJ / BOLL / volume / divergence) for A-share, HK and US stocks.',
			'search.placeholder': 'Code or name, e.g. 600519, 00700, AAPL',
			'search.empty': 'No matching instrument',
			'search.loading': 'Searching…',
			'period.day': 'Day',
			'period.week': 'Week',
			'period.month': 'Month',
			'action.refresh': 'Refresh',
			'action.loading': 'Loading…',
			'action.retry': 'Retry',
			'quick.title': 'Quick look',
			'verdict.score': 'Score',
			'verdict.counter': 'Counter',
			'section.plan': 'Plan',
			'section.chart': 'Price action and signals',
			'section.signals': 'Recent triggers',
			'section.stats': 'Historical signal quality',
			'plan.zone.buy': 'Buy zone',
			'plan.zone.sell': 'Trim zone',
			'plan.zone.hold': 'Watch range',
			'plan.stop.buy': 'Stop',
			'plan.stop.sell': 'Invalid above',
			'plan.stop.hold': 'Exit below',
			'plan.target': 'Targets',
			'plan.support': 'Support',
			'plan.resistance': 'Resistance',
			'signals.buy': 'Buy',
			'signals.sell': 'Sell',
			'signals.barsAgo': 'bars ago',
			'signals.valid': 'still valid',
			'signals.invalidated': 'cancelled by an opposite signal',
			'signals.afterFrom': 'since then',
			'signals.afterTo': '',
			'signals.metric': 'positive = call paid off',
			'stats.buy': 'Buy',
			'stats.sell': 'Sell',
			'stats.count': 'Samples',
			'stats.win': 'Win rate',
			'stats.avg': 'Mean',
			'stats.horizon': '{n} bars after each signal, positive = call paid off',
			'stats.best': 'best',
			'stats.worst': 'worst',
			'stats.empty': 'Not enough history',
			'chart.legend': 'red = up, green = down · B buy · S sell',
			'chart.moving': 'Moving averages',
			'chart.empty': 'No bars',
			'chart.volume': 'Volume',
			'chart.close': 'Close',
			'indicator.title': 'Indicators',
			'caveat.prefix': 'Note',
			'error.title': 'Lookup failed',
			'crash.prefix': 'Panel render error: ',
			'crash.hint': ' (send this message over and it gets fixed; other panels are unaffected)',
			'footer.disclaimer': 'Delayed close prices. Technical reference only, not investment advice.',
			'footer.hfq': 'back-adjusted (front adjustment distorts long history)',
			'meta.updated': 'updated',
			'meta.cached': 'cached',
			'meta.fresh': 'fetched',
			'meta.bars': 'bars',
		};

		const CSS = `
.sss-root {
	--sss-up: var(--dsw-alias-state-error-primary);
	--sss-down: var(--dsw-alias-state-success-primary);
	display: flex; flex-direction: column; gap: 12px;
	height: 100%; min-height: 0; box-sizing: border-box;
	padding: 16px; overflow-y: auto;
	background: var(--dsw-alias-bg-base); color: var(--dsw-alias-label-primary);
	font: 13px/1.5 system-ui, -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif;
}
.sss-head { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.sss-title { font-size: 15px; font-weight: 650; }
.sss-sub { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.sss-grow { flex: 1 1 auto; }
.sss-search { position: relative; width: min(300px, 100%); }
.sss-input {
	width: 100%; box-sizing: border-box; padding: 7px 10px;
	border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px;
	background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
	font: inherit; outline: none;
}
.sss-input:focus { border-color: var(--dsw-alias-brand-primary); }
.sss-menu {
	position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; right: 0;
	max-height: 260px; overflow-y: auto; padding: 4px;
	border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px;
	background: var(--dsw-alias-bg-overlay);
	box-shadow: 0 12px 28px rgba(0, 0, 0, 0.18);
}
.sss-opt {
	display: flex; gap: 8px; align-items: baseline; width: 100%;
	padding: 6px 8px; border: 0; border-radius: 6px; cursor: pointer;
	background: transparent; color: inherit; font: inherit; text-align: left;
}
.sss-opt:hover, .sss-opt[data-active="1"] { background: var(--dsw-alias-bg-layer-2); }
.sss-opt-code { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.sss-seg { display: inline-flex; padding: 2px; gap: 2px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.sss-seg-btn {
	padding: 5px 10px; border: 0; border-radius: 6px; cursor: pointer;
	background: transparent; color: var(--dsw-alias-label-secondary); font: inherit;
}
.sss-seg-btn[data-on="1"] { background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary); font-weight: 600; }
.sss-btn {
	padding: 6px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px;
	background: var(--dsw-alias-bg-layer-1); color: var(--dsw-alias-label-primary);
	font: inherit; cursor: pointer;
}
.sss-btn:hover { border-color: var(--dsw-alias-brand-primary); }
.sss-btn:disabled { opacity: 0.55; cursor: default; }
.sss-chips { display: flex; flex-wrap: wrap; gap: 6px; }
.sss-chip {
	padding: 4px 9px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px;
	background: transparent; color: var(--dsw-alias-label-secondary); font: inherit; cursor: pointer;
}
.sss-chip:hover { color: var(--dsw-alias-label-primary); border-color: var(--dsw-alias-border-l2); }
.sss-card {
	display: flex; flex-direction: column; gap: 10px;
	padding: 12px 14px; border: 1px solid var(--dsw-alias-border-l1); border-radius: 12px;
	background: var(--dsw-alias-bg-layer-1);
}
.sss-card-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sss-card-title { font-weight: 620; }
.sss-quote { display: flex; align-items: baseline; gap: 10px; flex-wrap: wrap; }
.sss-name { font-size: 15px; font-weight: 650; }
.sss-code { color: var(--dsw-alias-label-secondary); font-variant-numeric: tabular-nums; }
.sss-price { font-size: 26px; font-weight: 680; font-variant-numeric: tabular-nums; letter-spacing: -0.5px; }
.sss-change { font-weight: 600; font-variant-numeric: tabular-nums; }
.sss-up { color: var(--sss-up); }
.sss-down { color: var(--sss-down); }
.sss-flat { color: var(--dsw-alias-label-secondary); }
.sss-badge {
	display: inline-flex; align-items: center; gap: 6px;
	padding: 4px 10px; border-radius: 999px; border: 1px solid currentColor;
	font-weight: 640; font-size: 13px;
}
.sss-scorewrap { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.sss-track { position: relative; flex: 1 1 160px; height: 8px; border-radius: 999px; background: var(--dsw-alias-bg-layer-2); overflow: hidden; }
.sss-fill { position: absolute; inset: 0 auto 0 0; border-radius: 999px; background: currentColor; opacity: 0.75; }
.sss-mid { position: absolute; top: -2px; bottom: -2px; left: 50%; width: 1px; background: var(--dsw-alias-border-l2); }
.sss-summary { color: var(--dsw-alias-label-primary); }
.sss-list { display: flex; flex-wrap: wrap; gap: 6px; }
.sss-pill {
	padding: 3px 8px; border-radius: 999px; font-size: 12px;
	border: 1px solid var(--dsw-alias-border-l1); background: var(--dsw-alias-bg-layer-2);
}
.sss-pill[data-side="buy"] { border-color: var(--dsw-alias-brand-primary); }
.sss-pill[data-side="sell"] { border-color: var(--dsw-alias-state-warn-primary); }
.sss-pill-counter { border-style: dashed; color: var(--dsw-alias-label-secondary); }
.sss-pill-when { color: var(--dsw-alias-label-secondary); }
.sss-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(132px, 1fr)); gap: 8px; }
.sss-cell { padding: 8px 10px; border-radius: 8px; background: var(--dsw-alias-bg-layer-2); }
.sss-cell-label { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.sss-cell-value { font-weight: 620; font-variant-numeric: tabular-nums; }
.sss-chartwrap { position: relative; }
.sss-chart { display: block; width: 100%; }
.sss-tip {
	position: absolute; z-index: 10; min-width: 150px; padding: 7px 9px;
	border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px;
	background: var(--dsw-alias-bg-overlay); pointer-events: none;
	font-size: 12px; box-shadow: 0 8px 20px rgba(0, 0, 0, 0.16);
}
.sss-tip-row { display: flex; justify-content: space-between; gap: 12px; }
.sss-tip-key { color: var(--dsw-alias-label-secondary); }
.sss-legend { display: flex; flex-wrap: wrap; gap: 12px; color: var(--dsw-alias-label-secondary); font-size: 12px; }
.sss-legend i { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 5px; vertical-align: -1px; }
.sss-table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
.sss-table th, .sss-table td { padding: 5px 6px; text-align: right; border-bottom: 1px solid var(--dsw-alias-border-l1); }
.sss-table th:first-child, .sss-table td:first-child { text-align: left; }
.sss-table th { color: var(--dsw-alias-label-secondary); font-weight: 500; font-size: 12px; }
.sss-error { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; color: var(--dsw-alias-state-error-primary); }
.sss-note { color: var(--dsw-alias-state-warn-primary); font-size: 12px; }
.sss-foot { color: var(--dsw-alias-label-secondary); font-size: 11px; }
.sss-empty { color: var(--dsw-alias-label-secondary); padding: 8px 0; }
.sss-loading { color: var(--dsw-alias-label-secondary); font-size: 12px; }
@media (max-width: 560px) {
	.sss-root { padding: 10px; }
	.sss-price { font-size: 22px; }
}
`;

		/* ---------- small helpers ---------- */

		function digitsOf(price) {
			const value = Math.abs(Number(price));
			if (!Number.isFinite(value)) return 2;
			if (value >= 1) return 2;
			if (value >= 0.1) return 3;
			return 4;
		}

		function num(value, digits = 2) {
			if (value === null || value === void 0 || value === '' || !Number.isFinite(Number(value))) return '—';
			return Number(value).toFixed(digits);
		}

		function pctText(value) {
			if (value === null || value === void 0 || !Number.isFinite(Number(value))) return '—';
			const n = Number(value);
			return `${n > 0 ? '+' : ''}${n.toFixed(2)}%`;
		}

		function toneClass(value) {
			const n = Number(value);
			if (!Number.isFinite(n) || n === 0) return 'sss-flat';
			return n > 0 ? 'sss-up' : 'sss-down';
		}

		const TONE_VAR = {
			buy: 'var(--dsw-alias-brand-primary)',
			sell: 'var(--dsw-alias-state-warn-primary)',
			hold: 'var(--dsw-alias-label-secondary)',
		};

		function currencyOf(data) {
			if (data?.currency === 'HKD') return 'HK$';
			if (data?.currency === 'USD') return '$';
			return '¥';
		}

		function volumeText(value, market) {
			const n = Number(value);
			if (!Number.isFinite(n) || n <= 0) return '—';
			if (market === 'cn') {
				if (n >= 1e8) return `${(n / 1e8).toFixed(2)} 亿股`;
				if (n >= 1e4) return `${(n / 1e4).toFixed(1)} 万股`;
				return `${Math.round(n)} 股`;
			}
			if (n >= 1e9) return `${(n / 1e9).toFixed(2)}B`;
			if (n >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
			if (n >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
			return String(Math.round(n));
		}

		function readPrefs() {
			try {
				const raw = window.localStorage.getItem(LS_PREFS);
				const parsed = raw === null ? null : JSON.parse(raw);
				const symbol = typeof parsed?.symbol === 'string' && parsed.symbol !== '' ? parsed.symbol : 'sh600519';
				const period = ['day', 'week', 'month'].includes(parsed?.period) ? parsed.period : 'day';
				return { symbol, period };
			} catch {
				return { symbol: 'sh600519', period: 'day' };
			}
		}

		function writePrefs(prefs) {
			try {
				window.localStorage.setItem(LS_PREFS, JSON.stringify(prefs));
			} catch {
				// storage may be unavailable; the panel still works
			}
		}

		async function readJson(url) {
			const response = await fetch(url, { headers: { accept: 'application/json' } });
			const body = await response.json().catch(() => null);
			if (response.ok && body !== null && body.ok === true) return body.data;
			const message = body?.error?.message ?? `HTTP ${response.status}`;
			throw new Error(String(message));
		}

		/* ---------- chart geometry ---------- */

		const CHART = { height: 320, padLeft: 8, padRight: 58, padTop: 12, padBottom: 18, volume: 54, gap: 12 };

		function linePath(points) {
			let out = '';
			let open = false;
			for (const point of points) {
				if (point === null) {
					open = false;
					continue;
				}
				out += `${open ? 'L' : 'M'}${point[0].toFixed(1)} ${point[1].toFixed(1)}`;
				open = true;
			}
			return out;
		}

		function buildChart(data, width) {
			const bars = Array.isArray(data?.bars) ? data.bars : [];
			if (bars.length === 0 || width <= 0) return null;
			const visible = Math.min(bars.length, VISIBLE_BARS);
			const start = bars.length - visible;
			const plot = bars.slice(start);
			const series = data?.series ?? {};
			const W = Math.max(300, Math.round(width));
			const priceTop = CHART.padTop;
			const priceHeight = CHART.height - CHART.padTop - CHART.padBottom - CHART.volume - CHART.gap;
			const priceBottom = priceTop + priceHeight;
			const volTop = priceBottom + CHART.gap;
			const volBottom = volTop + CHART.volume;
			const plotWidth = W - CHART.padLeft - CHART.padRight;
			const step = plotWidth / visible;
			const candle = Math.max(1.5, Math.min(11, step * 0.62));
			const xOf = (index) => CHART.padLeft + (index - start + 0.5) * step;

			let low = Infinity;
			let high = -Infinity;
			for (const bar of plot) {
				low = Math.min(low, bar.l);
				high = Math.max(high, bar.h);
			}
			const overlays = [
				series.ma5 ?? [],
				series.ma20 ?? [],
				series.bollUpper ?? [],
				series.bollLower ?? [],
			];
			for (const list of overlays) {
				for (let i = start; i < bars.length; i++) {
					const value = list[i];
					if (Number.isFinite(value)) {
						low = Math.min(low, value);
						high = Math.max(high, value);
					}
				}
			}
			if (!Number.isFinite(low) || !Number.isFinite(high) || high <= low) {
				low = plot[0].l * 0.98;
				high = plot[0].h * 1.02;
			}
			const padPrice = (high - low) * 0.04 || high * 0.01;
			const min = low - padPrice;
			const max = high + padPrice;
			const yOf = (value) => priceBottom - ((value - min) / (max - min)) * priceHeight;

			let maxVolume = 0;
			for (const bar of plot) maxVolume = Math.max(maxVolume, Number(bar.v) || 0);
			const volY = (value) => (maxVolume <= 0 ? volBottom : volBottom - (Math.max(0, Number(value) || 0) / maxVolume) * CHART.volume);

			const candles = plot.map((bar, offset) => {
				const index = start + offset;
				const up = bar.c >= bar.o;
				const x = xOf(index);
				const yOpen = yOf(bar.o);
				const yClose = yOf(bar.c);
				const bodyTop = Math.min(yOpen, yClose);
				const bodyHeight = Math.max(1, Math.abs(yClose - yOpen));
				return {
					index,
					date: bar.t,
					bar,
					up,
					x,
					bodyX: x - candle / 2,
					bodyW: candle,
					bodyY: bodyTop,
					bodyH: bodyHeight,
					wickTop: yOf(bar.h),
					wickBottom: yOf(bar.l),
					volY: volY(bar.v),
					volH: Math.max(1, volBottom - volY(bar.v)),
				};
			});

			const seriesPoints = (list, from = start, scale = yOf) => {
				const points = [];
				for (let i = from; i < bars.length; i++) {
					const value = list[i];
					points.push(Number.isFinite(value) ? [xOf(i), scale(value)] : null);
				}
				return points;
			};

			const markers = [];
			const events = Array.isArray(data?.events) ? data.events : [];
			for (const event of events) {
				if (event.index < start) continue;
				const target = candles[event.index - start];
				if (target === void 0) continue;
				const sell = event.side === 'sell';
				markers.push({
					x: target.x,
					y: sell ? target.wickTop - 9 : target.wickBottom + 13,
					side: sell ? 'sell' : 'buy',
					text: sell ? 'S' : 'B',
					date: event.date,
				});
			}

			const rules = [];
			const levels = data?.levels ?? {};
			const dashed = (value, color) => {
				if (!Number.isFinite(value)) return;
				if (value < min || value > max) return;
				rules.push({ y: yOf(value), value, color });
			};
			if (Number.isFinite(levels.zone?.low) && Number.isFinite(levels.zone?.high)) {
				const top = yOf(Math.min(max, Math.max(min, levels.zone.high)));
				const bottom = yOf(Math.min(max, Math.max(min, levels.zone.low)));
				rules.push({ kind: 'band', y: top, height: Math.max(2, bottom - top), color: TONE_VAR[data.tone] ?? TONE_VAR.hold });
			}
			if (Number.isFinite(levels.stop)) dashed(levels.stop, 'var(--dsw-alias-state-error-primary)');
			for (const target of levels.targets ?? []) dashed(target.price, 'var(--dsw-alias-state-success-primary)');

			const priceTicks = [];
			for (let i = 0; i <= 3; i++) {
				const value = min + ((max - min) * i) / 3;
				priceTicks.push({ y: yOf(value), label: num(value, digitsOf(data.price)) });
			}
			const dateTicks = [];
			const tickCount = W < 420 ? 2 : 4;
			for (let i = 0; i < tickCount; i++) {
				const offset = Math.round(((visible - 1) * i) / Math.max(1, tickCount - 1));
				const bar = plot[offset];
				if (bar === void 0) continue;
				dateTicks.push({ x: xOf(start + offset), label: String(bar.t).slice(5) });
			}

			return {
				W,
				height: CHART.height,
				priceTop,
				priceBottom,
				volTop,
				volBottom,
				plotLeft: CHART.padLeft,
				plotRight: W - CHART.padRight,
				step,
				start,
				visible,
				min,
				max,
				candles,
				markers,
				rules,
				priceTicks,
				dateTicks,
				paths: {
					ma5: linePath(seriesPoints(series.ma5 ?? [])),
					ma20: linePath(seriesPoints(series.ma20 ?? [])),
					bollUpper: linePath(seriesPoints(series.bollUpper ?? [])),
					bollLower: linePath(seriesPoints(series.bollLower ?? [])),
				},
				xOf,
				yOf,
			};
		}

		/* ---------- chart component ---------- */

		function useWidth(ref) {
			const [width, setWidth] = useState(0);
			useEffect(() => {
				const node = ref.current;
				if (node === null || node === void 0) return;
				const measure = () => setWidth(node.clientWidth || 0);
				measure();
				if (typeof ResizeObserver !== 'function') return;
				const observer = new ResizeObserver(measure);
				observer.observe(node);
				return () => observer.disconnect();
			}, [ref]);
			return width;
		}

		function Chart({ data, t }) {
			const wrapRef = useRef(null);
			const width = useWidth(wrapRef);
			const [hover, setHover] = useState(null);
			const model = useMemo(() => buildChart(data, width), [data, width]);
			const digits = digitsOf(data?.price);

			const onMove = useCallback(
				(event) => {
					if (model === null) return;
					const rect = event.currentTarget.getBoundingClientRect();
					const x = event.clientX - rect.left;
					const offset = Math.floor((x - model.plotLeft) / model.step);
					if (offset < 0 || offset >= model.visible) {
						setHover(null);
						return;
					}
					setHover({ offset, x: model.plotLeft + (offset + 0.5) * model.step });
				},
				[model],
			);

			const hovered = hover === null || model === null ? null : model.candles[hover.offset] ?? null;

			return h(
				'div',
				{ className: 'sss-chartwrap', ref: wrapRef },
				model === null
					? h('div', { className: 'sss-empty' }, t('chart.empty'))
					: h(
							'svg',
							{
								className: 'sss-chart',
								viewBox: `0 0 ${model.W} ${model.height}`,
								height: model.height,
								role: 'img',
								onMouseMove: onMove,
								onMouseLeave: () => setHover(null),
							},
							// grid + price axis
							model.priceTicks.map((tick) =>
								h(
									'g',
									{ key: `pt-${tick.label}-${tick.y}` },
									h('line', {
										x1: model.plotLeft,
										x2: model.plotRight,
										y1: tick.y,
										y2: tick.y,
										stroke: 'var(--dsw-alias-border-l1)',
										strokeWidth: 1,
										strokeDasharray: '3 4',
									}),
									h(
										'text',
										{
											x: model.W - 4,
											y: tick.y + 3.5,
											textAnchor: 'end',
											fontSize: 10,
											fill: 'var(--dsw-alias-label-secondary)',
										},
										tick.label,
									),
								),
							),
							// plan band and level rules
							model.rules.map((rule, index) =>
								rule.kind === 'band'
									? h('rect', {
											key: `b-${index}`,
											x: model.plotLeft,
											y: rule.y,
											width: model.plotRight - model.plotLeft,
											height: rule.height,
											fill: rule.color,
											opacity: 0.1,
										})
									: h('line', {
											key: `r-${index}`,
											x1: model.plotLeft,
											x2: model.plotRight,
											y1: rule.y,
											y2: rule.y,
											stroke: rule.color,
											strokeWidth: 1,
											strokeDasharray: '5 4',
											opacity: 0.75,
										}),
							),
							// volume bars
							model.candles.map((item) =>
								h('rect', {
									key: `v-${item.index}`,
									x: item.bodyX,
									y: item.volY,
									width: Math.max(1, item.bodyW),
									height: item.volH,
									fill: item.up ? 'var(--sss-up)' : 'var(--sss-down)',
									opacity: 0.4,
								}),
							),
							// candles
							model.candles.map((item) =>
								h(
									'g',
									{ key: `c-${item.index}` },
									h('line', {
										x1: item.x,
										x2: item.x,
										y1: item.wickTop,
										y2: item.wickBottom,
										stroke: item.up ? 'var(--sss-up)' : 'var(--sss-down)',
										strokeWidth: 1,
									}),
									h('rect', {
										x: item.bodyX,
										y: item.bodyY,
										width: Math.max(1, item.bodyW),
										height: item.bodyH,
										fill: item.up ? 'var(--sss-up)' : 'var(--sss-down)',
										opacity: item.up ? 0.95 : 0.9,
									}),
								),
							),
							// overlays
							h('path', { d: model.paths.ma5, fill: 'none', stroke: 'var(--dsw-alias-brand-primary)', strokeWidth: 1.3, opacity: 0.9 }),
							h('path', { d: model.paths.ma20, fill: 'none', stroke: 'var(--dsw-alias-state-warn-primary)', strokeWidth: 1.3, opacity: 0.85 }),
							h('path', { d: model.paths.bollUpper, fill: 'none', stroke: 'var(--dsw-alias-label-secondary)', strokeWidth: 1, strokeDasharray: '4 3', opacity: 0.55 }),
							h('path', { d: model.paths.bollLower, fill: 'none', stroke: 'var(--dsw-alias-label-secondary)', strokeWidth: 1, strokeDasharray: '4 3', opacity: 0.55 }),
							// date axis
							model.dateTicks.map((tick) =>
								h(
									'text',
									{
										key: `dt-${tick.label}-${tick.x}`,
										x: tick.x,
										y: model.height - 5,
										textAnchor: 'middle',
										fontSize: 10,
										fill: 'var(--dsw-alias-label-secondary)',
									},
									tick.label,
								),
							),
							// signal markers
							model.markers.map((marker, index) =>
								h(
									'g',
									{ key: `m-${index}-${marker.date}` },
									h('circle', {
										cx: marker.x,
										cy: marker.y - 3.5,
										r: 7,
										fill: marker.side === 'sell' ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-brand-primary)',
										opacity: 0.16,
									}),
									h(
										'text',
										{
											x: marker.x,
											y: marker.y,
											textAnchor: 'middle',
											fontSize: 10,
											fontWeight: 700,
											fill: marker.side === 'sell' ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-brand-primary)',
										},
										marker.text,
									),
								),
							),
							// crosshair
							hover === null
								? null
								: h(
										'g',
										null,
										h('line', {
											x1: hover.x,
											x2: hover.x,
											y1: model.priceTop,
											y2: model.volBottom,
											stroke: 'var(--dsw-alias-border-l2)',
											strokeWidth: 1,
											strokeDasharray: '3 3',
										}),
									),
						),
				hovered === null
					? null
					: h(
							'div',
							{
								className: 'sss-tip',
								style: {
									left: `${Math.min(Math.max(hover.x + 12, 8), Math.max(8, model.W - 190))}px`,
									top: '8px',
								},
							},
							h('div', { className: 'sss-tip-row' }, h('b', null, hovered.date)),
							h(
								'div',
								{ className: 'sss-tip-row' },
								h('span', { className: 'sss-tip-key' }, 'O / H'),
								h('span', null, `${num(hovered.bar.o, digits)} / ${num(hovered.bar.h, digits)}`),
							),
							h(
								'div',
								{ className: 'sss-tip-row' },
								h('span', { className: 'sss-tip-key' }, 'L / C'),
								h('span', null, `${num(hovered.bar.l, digits)} / ${num(hovered.bar.c, digits)}`),
							),
							h(
								'div',
								{ className: 'sss-tip-row' },
								h('span', { className: 'sss-tip-key' }, t('chart.volume')),
								h('span', null, volumeText(hovered.bar.v, data?.market)),
							),
							h(
								'div',
								{ className: 'sss-tip-row' },
								h('span', { className: 'sss-tip-key' }, 'MA5 / MA20'),
								h(
									'span',
									null,
									`${num(data?.series?.ma5?.[hovered.index], digits)} / ${num(data?.series?.ma20?.[hovered.index], digits)}`,
								),
							),
						),
			);
		}

		/* ---------- pieces ---------- */

		function Legend({ t }) {
			return h(
				'div',
				{ className: 'sss-legend' },
				h('span', null, h('i', { style: { background: 'var(--sss-up)' } }), t('chart.legend').split('·')[0].trim()),
				h('span', null, h('i', { style: { background: 'var(--sss-down)' } }), (t('chart.legend').split('·')[1] ?? '').trim()),
				h('span', null, h('i', { style: { background: 'var(--dsw-alias-brand-primary)' } }), 'MA5 / B'),
				h('span', null, h('i', { style: { background: 'var(--dsw-alias-state-warn-primary)' } }), 'MA20 / S'),
				h('span', null, h('i', { style: { border: '1px dashed var(--dsw-alias-label-secondary)' } }), 'BOLL'),
			);
		}

		function Cell({ label, value, tone }) {
			return h(
				'div',
				{ className: 'sss-cell' },
				h('div', { className: 'sss-cell-label' }, label),
				h('div', { className: 'sss-cell-value' + (tone === void 0 ? '' : ` ${tone}`) }, value),
			);
		}

		function VerdictCard({ data, t }) {
			const digits = digitsOf(data.price);
			const tone = TONE_VAR[data.tone] ?? TONE_VAR.hold;
			const fill = Math.max(0, Math.min(100, ((Number(data.score) + 10) / 20) * 100));
			return h(
				'div',
				{ className: 'sss-card' },
				h(
					'div',
					{ className: 'sss-quote' },
					h('span', { className: 'sss-name' }, data.name ?? data.display),
					h('span', { className: 'sss-code' }, data.symbol.toUpperCase()),
					h(
						'span',
						{ className: 'sss-badge', style: { color: tone, background: 'var(--dsw-alias-bg-layer-2)' } },
						data.verdictLabel,
					),
					h('span', { className: 'sss-grow' }),
					h('span', { className: 'sss-price' }, `${currencyOf(data)}${num(data.price, digits)}`),
					h('span', { className: 'sss-change ' + toneClass(data.changePct) }, pctText(data.changePct)),
				),
				h(
					'div',
					{ className: 'sss-scorewrap', style: { color: tone } },
					h('span', { className: 'sss-sub' }, `${t('verdict.score')} ${Number(data.score) > 0 ? '+' : ''}${data.score}`),
					h(
						'div',
						{ className: 'sss-track' },
						h('div', { className: 'sss-fill', style: { width: `${fill}%` } }),
						h('div', { className: 'sss-mid' }),
					),
				),
				h('div', { className: 'sss-summary' }, data.summary),
				data.reasons !== void 0 && data.reasons.length > 0
					? h(
							'div',
							{ className: 'sss-list' },
							data.reasons.map((reason) =>
								h(
									'span',
									{ key: reason.id, className: 'sss-pill', 'data-side': reason.side },
									reason.text,
									h(
										'span',
										{ className: 'sss-pill-when' },
										reason.barsAgo === 0 ? ' · 当根' : ` · ${reason.barsAgo} ${t('signals.barsAgo')}`,
									),
								),
							),
						)
					: null,
				data.counter !== void 0 && data.counter.length > 0
					? h(
							'div',
							{ className: 'sss-list' },
							data.counter.map((item) =>
								h(
									'span',
									{ key: item.id, className: 'sss-pill sss-pill-counter', 'data-side': item.side },
									`${t('verdict.counter')}：${item.text}`,
									h(
										'span',
										{ className: 'sss-pill-when' },
										item.barsAgo === 0 ? ' · 当根' : ` · ${item.barsAgo} ${t('signals.barsAgo')}`,
									),
								),
							),
						)
					: null,
			);
		}

		function PlanCard({ data, t }) {
			const digits = digitsOf(data.price);
			const levels = data.levels ?? {};
			const mode = levels.mode ?? 'hold';
			const zone = levels.zone;
			const currency = currencyOf(data);
			const price = (value) => `${currency}${num(value, digits)}`;
			const cells = [];
			if (zone !== null && zone !== void 0) {
				cells.push({ label: t(`plan.zone.${mode}`), value: `${num(zone.low, digits)} – ${num(zone.high, digits)}` });
			}
			if (Number.isFinite(levels.stop)) cells.push({ label: t(`plan.stop.${mode}`), value: price(levels.stop) });
			for (const target of levels.targets ?? []) {
				cells.push({ label: `${t('plan.target')} · ${target.label}`, value: price(target.price) });
			}
			const structure = [
				['plan.support', levels.supports ?? [], 'var(--dsw-alias-state-success-primary)'],
				['plan.resistance', levels.resistances ?? [], 'var(--dsw-alias-state-error-primary)'],
			];
			return h(
				'div',
				{ className: 'sss-card' },
				h('div', { className: 'sss-card-head' }, h('span', { className: 'sss-card-title' }, t('section.plan'))),
				h('div', { className: 'sss-grid' }, cells.map((cell) => h(Cell, { key: cell.label, label: cell.label, value: cell.value }))),
				structure.map(([key, list, color]) =>
					list.length === 0
						? null
						: h(
								'div',
								{ key, className: 'sss-sub' },
								`${t(key)}：`,
								list.map((item, index) =>
									h('span', { key: `${item.label}-${index}` }, index === 0 ? '' : ' · ', h('span', { style: { color } }, `${item.label} ${num(item.price, digits)}`)),
								),
							),
				),
			);
		}

		function SignalsCard({ data, t }) {
			const digits = digitsOf(data.price);
			const rows = [];
			for (const [side, signal] of [
				['buy', data.lastBuy],
				['sell', data.lastSell],
			]) {
				if (signal === null || signal === void 0) continue;
				rows.push(
					h(
						'div',
						{ key: side, className: 'sss-cell' },
						h(
							'div',
							{ className: 'sss-cell-label' },
							`${t(`signals.${side}`)} · ${signal.date} · ${signal.barsAgo} ${t('signals.barsAgo')} · ${t('signals.metric')}`,
						),
						h(
							'div',
							{ className: 'sss-cell-value ' + toneClass(signal.profitPct) },
							`${num(signal.price, digits)} → ${pctText(signal.profitPct)}`,
						),
						h(
							'div',
							{ className: 'sss-sub', style: { color: signal.invalidated ? 'var(--dsw-alias-state-warn-primary)' : 'var(--dsw-alias-label-secondary)' } },
							signal.invalidated ? t('signals.invalidated') : t('signals.valid'),
						),
					),
				);
			}
			if (rows.length === 0) return null;
			return h(
				'div',
				{ className: 'sss-card' },
				h('div', { className: 'sss-card-head' }, h('span', { className: 'sss-card-title' }, t('section.signals'))),
				h('div', { className: 'sss-grid' }, rows),
			);
		}

		function StatsCard({ data, t }) {
			const stats = data.stats;
			if (stats === void 0 || stats === null) return null;
			const side = (key) => {
				const item = stats[key];
				const digits = 1;
				return h(
					'tr',
					{ key },
					h('td', null, t(`stats.${key}`)),
					h('td', null, item.count),
					h('td', null, item.winRate === null ? '—' : `${(item.winRate * 100).toFixed(digits)}%`),
					h('td', { className: toneClass(item.avgPct) }, pctText(item.avgPct)),
					h('td', { className: toneClass(item.bestPct) }, pctText(item.bestPct)),
					h('td', { className: toneClass(item.worstPct) }, pctText(item.worstPct)),
				);
			};
			const empty = stats.buy.count === 0 && stats.sell.count === 0;
			return h(
				'div',
				{ className: 'sss-card' },
				h(
					'div',
					{ className: 'sss-card-head' },
					h('span', { className: 'sss-card-title' }, t('section.stats')),
					h('span', { className: 'sss-sub' }, t('stats.horizon').replace('{n}', String(stats.horizon))),
				),
				empty
					? h('div', { className: 'sss-empty' }, t('stats.empty'))
					: h(
							'table',
							{ className: 'sss-table' },
							h(
								'thead',
								null,
								h(
									'tr',
									null,
									h('th', null, ''),
									h('th', null, t('stats.count')),
									h('th', null, t('stats.win')),
									h('th', null, t('stats.avg')),
									h('th', null, t('stats.best')),
									h('th', null, t('stats.worst')),
								),
							),
							h('tbody', null, ['buy', 'sell'].map(side)),
						),
			);
		}

		function IndicatorCard({ data }) {
			const item = data.indicators ?? {};
			const digits = digitsOf(data.price);
			const cells = [
				['MA5 / MA20', `${num(item.ma5, digits)} / ${num(item.ma20, digits)}`],
				['MA60', num(item.ma60, digits)],
				['MACD', `${num(item.dif, 2)} / ${num(item.dea, 2)}`],
				['KDJ', `${num(item.k, 1)} / ${num(item.d, 1)} / ${num(item.j, 1)}`],
				['BOLL', `${num(item.bollUpper, digits)} / ${num(item.bollLower, digits)}`],
				['ATR', num(item.atr, digits)],
				['成交量', volumeText(data.bars?.[data.bars.length - 1]?.v, data.market)],
				['K 线', `${data.count}`],
			];
			return h(
				'div',
				{ className: 'sss-card' },
				h('div', { className: 'sss-card-head' }, h('span', { className: 'sss-card-title' }, '当前指标')),
				h('div', { className: 'sss-grid' }, cells.map(([label, value]) => h(Cell, { key: label, label, value }))),
			);
		}

		const QUICK = [
			{ symbol: 'sh000001', label: '上证指数' },
			{ symbol: 'sh600519', label: '贵州茅台' },
			{ symbol: 'hk00700', label: '腾讯控股' },
			{ symbol: 'usAAPL', label: '苹果' },
			{ symbol: 'usINX', label: '标普500' },
		];

		/* ---------- the board ---------- */

		function Board({ t }) {
			const initial = useMemo(() => readPrefs(), []);
			const [symbol, setSymbol] = useState(initial.symbol);
			const [period, setPeriod] = useState(initial.period);
			const [data, setData] = useState(null);
			const [error, setError] = useState(null);
			const [busy, setBusy] = useState(false);
			const [query, setQuery] = useState('');
			const [hits, setHits] = useState([]);
			const [searching, setSearching] = useState(false);
			const [menuOpen, setMenuOpen] = useState(false);
			const requestSeq = useRef(0);

			const load = useCallback(
				async (nextSymbol, nextPeriod, fresh) => {
					const seq = requestSeq.current + 1;
					requestSeq.current = seq;
					setBusy(true);
					setError(null);
					try {
						const url = `${BASE}/state?symbol=${encodeURIComponent(nextSymbol)}&period=${nextPeriod}&count=240${fresh ? '&fresh=1' : ''}`;
						const payload = await readJson(url);
						if (requestSeq.current === seq) setData(payload);
					} catch (problem) {
						if (requestSeq.current === seq) {
							setError(problem instanceof Error ? problem.message : String(problem));
							setData(null);
						}
					} finally {
						if (requestSeq.current === seq) setBusy(false);
					}
				},
				[],
			);

			useEffect(() => {
				writePrefs({ symbol, period });
				load(symbol, period, false);
			}, [symbol, period, load]);

			useEffect(() => {
				const text = query.trim();
				if (text === '') {
					setHits([]);
					return;
				}
				setSearching(true);
				const timer = setTimeout(async () => {
					try {
						const items = await readJson(`${BASE}/search?q=${encodeURIComponent(text)}&limit=8`);
						setHits(Array.isArray(items) ? items : []);
						setMenuOpen(true);
					} catch {
						setHits([]);
					} finally {
						setSearching(false);
					}
				}, 260);
				return () => clearTimeout(timer);
			}, [query]);

			const choose = (item) => {
				setSymbol(item.symbol);
				setQuery('');
				setMenuOpen(false);
			};

			const body = [];
			body.push(
				h(
					'div',
					{ key: 'head', className: 'sss-head' },
					h('div', null, h('div', { className: 'sss-title' }, t('panel.title')), h('div', { className: 'sss-sub' }, t('panel.hint'))),
					h('span', { className: 'sss-grow' }),
					h(
						'div',
						{ className: 'sss-search' },
						h('input', {
							className: 'sss-input',
							value: query,
							placeholder: t('search.placeholder'),
							onChange: (event) => setQuery(event.target.value),
							onFocus: () => {
								if (hits.length > 0) setMenuOpen(true);
							},
							onBlur: () => setTimeout(() => setMenuOpen(false), 160),
						}),
						menuOpen && query.trim() !== ''
							? h(
									'div',
									{ className: 'sss-menu' },
									searching && hits.length === 0
										? h('div', { className: 'sss-empty' }, t('search.loading'))
										: hits.length === 0
											? h('div', { className: 'sss-empty' }, t('search.empty'))
											: hits.map((item) =>
													h(
														'button',
														{ key: item.symbol, type: 'button', className: 'sss-opt', onMouseDown: () => choose(item) },
														h('span', null, item.name),
														h('span', { className: 'sss-grow' }),
														h('span', { className: 'sss-opt-code' }, item.symbol.toUpperCase()),
													),
												),
								)
							: null,
					),
					h(
						'div',
						{ className: 'sss-seg' },
						['day', 'week', 'month'].map((key) =>
							h(
								'button',
								{
									key,
									type: 'button',
									className: 'sss-seg-btn',
									'data-on': period === key ? '1' : '0',
									onClick: () => setPeriod(key),
								},
								t(`period.${key}`),
							),
						),
					),
					h(
						'button',
						{ type: 'button', className: 'sss-btn', disabled: busy, onClick: () => load(symbol, period, true) },
						busy ? t('action.loading') : t('action.refresh'),
					),
				),
			);

			body.push(
				h(
					'div',
					{ key: 'quick', className: 'sss-chips' },
					h('span', { className: 'sss-sub' }, `${t('quick.title')}：`),
					QUICK.map((item) =>
						h(
							'button',
							{ key: item.symbol, type: 'button', className: 'sss-chip', onClick: () => setSymbol(item.symbol) },
							item.label,
						),
					),
				),
			);

			if (error !== null) {
				body.push(
					h(
						'div',
						{ key: 'error', className: 'sss-card sss-error' },
						h('b', null, t('error.title')),
						h('span', null, error),
						h(
							'button',
							{ type: 'button', className: 'sss-btn', onClick: () => load(symbol, period, true) },
							t('action.retry'),
						),
					),
				);
			} else if (data === null) {
				body.push(h('div', { key: 'loading', className: 'sss-card sss-loading' }, t('action.loading')));
			} else {
				body.push(h(VerdictCard, { key: 'verdict', data, t }));
				body.push(
					h(
						'div',
						{ key: 'chart', className: 'sss-card' },
						h(
							'div',
							{ className: 'sss-card-head' },
							h('span', { className: 'sss-card-title' }, t('section.chart')),
							h('span', { className: 'sss-sub' }, `${data.name ?? data.display} · ${data.period === 'day' ? t('period.day') : data.period === 'week' ? t('period.week') : t('period.month')} · ${data.count} ${t('meta.bars')}`),
							h('span', { className: 'sss-grow' }),
							h('span', { className: 'sss-sub' }, t('chart.legend')),
						),
						h(Chart, { data, t }),
						h(Legend, { t }),
					),
				);
				body.push(h(PlanCard, { key: 'plan', data, t }));
				body.push(h(SignalsCard, { key: 'signals', data, t }));
				body.push(h(IndicatorCard, { key: 'indicators', data }));
				body.push(h(StatsCard, { key: 'stats', data, t }));
				if (typeof data.caveat === 'string' && data.caveat !== '') {
					body.push(h('div', { key: 'caveat', className: 'sss-note' }, `${t('caveat.prefix')}：${data.caveat}`));
				}
			}

			body.push(
				h(
					'div',
					{ key: 'foot', className: 'sss-foot' },
					`${data?.adjust === 'hfq' || data?.adjust === 'hfq-scaled' ? `${t('footer.hfq')} · ` : ''}${t('footer.disclaimer')} · ${t('meta.updated')} ${data?.fetchedAt === void 0 ? '—' : String(data.fetchedAt).replace('T', ' ').slice(0, 19)} · ${data?.cached === true ? t('meta.cached') : t('meta.fresh')}`,
				),
			);

			return h('div', { className: 'sss-root' }, body);
		}

		/* ---------- icon, boundary, apply ---------- */

		function PanelIcon() {
			return h(
				'svg',
				{ width: 20, height: 20, viewBox: '0 0 20 20', fill: 'none', 'aria-hidden': 'true' },
				h('rect', { x: 3, y: 7, width: 3, height: 7, rx: 1, fill: 'currentColor', opacity: 0.9 }),
				h('rect', { x: 8.5, y: 3.5, width: 3, height: 13, rx: 1, fill: 'currentColor' }),
				h('rect', { x: 14, y: 9, width: 3, height: 6, rx: 1, fill: 'currentColor', opacity: 0.55 }),
			);
		}

		class ErrorBoundary extends React.Component {
			constructor(props) {
				super(props);
				this.state = { error: null };
			}

			static getDerivedStateFromError(error) {
				return { error };
			}

			componentDidCatch(error) {
				console.error(`${PKG}: panel crashed`, error);
			}

			render() {
				if (this.state.error === null) return this.props.children;
				const message = String(this.state.error?.message ?? this.state.error);
				return h(
					'div',
					{ className: 'sss-root' },
					h('div', { className: 'sss-card sss-error' }, h('b', null, this.props.prefix + message), h('span', { className: 'sss-sub' }, this.props.hint())),
				);
			}
		}

		function apply(ctx) {
			ctx.effect(() => {
				const tag = document.createElement('style');
				tag.dataset.plugin = PKG;
				tag.textContent = CSS;
				document.head.append(tag);
				return () => tag.remove();
			}, `${PKG}: styles`);

			ctx.effect(() => ctx.locale.register(NS, { zh, en }), `${PKG}: locale`);

			const t = ctx.locale.bind(NS);

			ctx.slots.inject('sidebar.panellist', () =>
				ctx.slots.register(
					{
						name: 'sidebar.panellist',
						id: PANEL_ID,
						order: 34,
						label: () => ctx.locale.bind(NS)('panel.title'),
					},
					PanelIcon,
				),
			);

			function Panel() {
				return h(ErrorBoundary, { prefix: t('crash.prefix'), hint: () => t('crash.hint') }, h(Board, { t }));
			}

			ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL_ID }, Panel));
			console.log(`${PKG}: client half applied`);
		}

		return { inject: ['slots', 'locale'], apply };
	},
});
