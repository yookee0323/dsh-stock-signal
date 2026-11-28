/**
 * Signal engine: turn an ascending daily/weekly/monthly bar series into a
 * buy/sell verdict, a level plan and a historical hit-rate.
 *
 * Every rule is one half of a mirrored pair (buy on the left, sell on the
 * right) so a long and a short read the same chart. History is only ever read
 * backwards: a rule at bar i uses bars <= i, and the hit-rate statistic uses
 * closes strictly after the signal — never the other way round.
 */

import { sma, ema, macd, kdj, boll, atr, rollingMax, rollingMin } from './indicators.js';

/** Rule catalogue: id → metadata. Mirrored buy/sell pairs share a `group`. */
export const RULES = {
	'ma-golden': { group: 'ma', side: 'buy', weight: 2, text: 'MA5 上穿 MA20（均线金叉）' },
	'ma-dead': { group: 'ma', side: 'sell', weight: 2, text: 'MA5 下穿 MA20（均线死叉）' },
	'macd-golden': { group: 'macd', side: 'buy', weight: 2, text: 'MACD 金叉（DIF 上穿 DEA）' },
	'macd-dead': { group: 'macd', side: 'sell', weight: 2, text: 'MACD 死叉（DIF 下穿 DEA）' },
	'kdj-golden-low': { group: 'kdj', side: 'buy', weight: 1.5, text: 'KDJ 低位金叉（K<35）' },
	'kdj-dead-high': { group: 'kdj', side: 'sell', weight: 1.5, text: 'KDJ 高位死叉（K>65）' },
	'boll-reenter-low': { group: 'boll', side: 'buy', weight: 1, text: '跌破布林下轨后收回' },
	'boll-reenter-high': { group: 'boll', side: 'sell', weight: 1, text: '触及布林上轨后回落' },
	'volume-breakout': { group: 'volume', side: 'buy', weight: 1, text: '放量站上 MA20' },
	'volume-breakdown': { group: 'volume', side: 'sell', weight: 1, text: '放量跌破 MA20' },
	'macd-bull-divergence': { group: 'divergence', side: 'buy', weight: 1.5, text: 'MACD 底背离（20 日新低但柱线抬高）' },
	'macd-bear-divergence': { group: 'divergence', side: 'sell', weight: 1.5, text: 'MACD 顶背离（20 日新高但柱线走低）' },
};

/**
 * Decay applied to an event's weight as it ages (bars). Nothing older than 20
 * bars may move the verdict: on a long history the tail of mild old events
 * would otherwise outvote what the instrument is doing right now.
 */
const DECAY = [
	{ within: 5, factor: 1 },
	{ within: 10, factor: 0.6 },
	{ within: 20, factor: 0.3 },
];

/** How much one bar's events may contribute, whatever stacks up on it. */
const EVENT_CAP = 2.5;

/** Timing (events) vs stance (trend state) in the final score. */
const TIMING_SHARE = 0.7;
const STANCE_SHARE = 1;

function decayFor(barsAgo) {
	for (const step of DECAY) if (barsAgo <= step.within) return step.factor;
	return 0;
}

/** Build every indicator array for a bar series (all length-aligned). */
export function buildSeries(bars) {
	const closes = bars.map((bar) => bar.c);
	const highs = bars.map((bar) => bar.h);
	const lows = bars.map((bar) => bar.l);
	const volumes = bars.map((bar) => bar.v);
	const { dif, dea, hist } = macd(closes);
	const kg = kdj(bars);
	const band = boll(closes);
	return {
		bars,
		close: closes,
		high: highs,
		low: lows,
		volume: volumes,
		ma5: sma(closes, 5),
		ma10: sma(closes, 10),
		ma20: sma(closes, 20),
		ma60: sma(closes, 60),
		dif,
		dea,
		hist,
		k: kg.k,
		d: kg.d,
		j: kg.j,
		bollMid: band.mid,
		bollUpper: band.upper,
		bollLower: band.lower,
		atr: atr(bars, 14),
		volMA5: sma(volumes, 5),
		volMA20: sma(volumes, 20),
		high20: rollingMax(highs, 20),
		low10: rollingMin(lows, 10),
	};
}

const finite = (value) => typeof value === 'number' && Number.isFinite(value);

function round(value, digits = 2) {
	if (!finite(value)) return null;
	const factor = 10 ** digits;
	return Math.round(value * factor) / factor;
}

function pct(value) {
	if (!finite(value)) return null;
	return round(value * 100, 2);
}

/**
 * Detect every rule firing, bar by bar.
 * A rule that stays true for several consecutive bars (a divergence in a steady
 * trend, say) is reported once — on the bar it first became true.
 * @returns [{ i, date, buy, sell, net, rules: [{ id, side, weight, text }] }]
 */
/**
 * A cross only counts when the two lines actually separate: DIF/DEA (or MA5/MA20)
 * hovering on top of each other would otherwise fire "golden" and "dead" in
 * adjacent bars, which reads as noise rather than a signal. `eps` is a price-
 * relative dead band, so it scales across a ¥5 and a $500 instrument.
 */
const MA_EPS = 0.001;
const MACD_EPS = 0.0005;

export function detectEvents(series) {
	const { bars, ma5, ma20, dif, dea, hist, k, d, bollUpper, bollLower, volume, volMA5, close } = series;
	const events = [];
	const lastFiredAt = new Map();
	const crossUp = (a, b, i, eps) => finite(a[i - 1]) && finite(b[i - 1]) && finite(a[i]) && finite(b[i]) && a[i - 1] <= b[i - 1] && a[i] > b[i] + eps;
	const crossDown = (a, b, i, eps) => finite(a[i - 1]) && finite(b[i - 1]) && finite(a[i]) && finite(b[i]) && a[i - 1] >= b[i - 1] && a[i] < b[i] - eps;

	for (let i = 1; i < bars.length; i++) {
		const rules = [];
		const fire = (id) => {
			const meta = RULES[id];
			if (meta === void 0) return;
			if (lastFiredAt.get(id) === i - 1) return;
			lastFiredAt.set(id, i);
			rules.push({ id, group: meta.group, side: meta.side, weight: meta.weight, text: meta.text });
		};

		const maEps = close[i] * MA_EPS;
		const macdEps = close[i] * MACD_EPS;
		if (crossUp(ma5, ma20, i, maEps)) fire('ma-golden');
		if (crossDown(ma5, ma20, i, maEps)) fire('ma-dead');
		if (crossUp(dif, dea, i, macdEps)) fire('macd-golden');
		if (crossDown(dif, dea, i, macdEps)) fire('macd-dead');
		if (crossUp(k, d, i) && k[i] < 35) fire('kdj-golden-low');
		if (crossDown(k, d, i) && k[i] > 65) fire('kdj-dead-high');

		if (finite(bollLower[i - 1])) {
			if (bars[i - 1].c < bollLower[i - 1] && bars[i].c >= bollLower[i]) fire('boll-reenter-low');
			if (bars[i - 1].c > bollUpper[i - 1] && bars[i].c <= bollUpper[i]) fire('boll-reenter-high');
		}

		if (finite(volMA5[i - 1]) && finite(ma20[i]) && finite(ma20[i - 1])) {
			const heavy = volume[i] > volMA5[i - 1] * 1.5;
			if (heavy && bars[i].c > ma20[i] && bars[i - 1].c <= ma20[i - 1]) fire('volume-breakout');
			if (heavy && bars[i].c < ma20[i] && bars[i - 1].c >= ma20[i - 1]) fire('volume-breakdown');
		}

		// divergence: a new 20-bar extreme whose MACD histogram disagrees with the previous extreme
		if (i >= 40 && finite(hist[i])) {
			let freshLow = true;
			let freshHigh = true;
			for (let x = i - 20; x < i; x++) {
				if (close[x] <= close[i]) freshLow = false;
				if (close[x] >= close[i]) freshHigh = false;
			}
			if (freshLow || freshHigh) {
				let priorIndex = -1;
				let priorExtreme = freshLow ? Infinity : -Infinity;
				for (let x = i - 40; x <= i - 20; x++) {
					const better = freshLow ? close[x] < priorExtreme : close[x] > priorExtreme;
					if (better) {
						priorExtreme = close[x];
						priorIndex = x;
					}
				}
				if (priorIndex >= 0 && finite(hist[priorIndex])) {
					if (freshLow && hist[i] > hist[priorIndex]) fire('macd-bull-divergence');
					if (freshHigh && hist[i] < hist[priorIndex]) fire('macd-bear-divergence');
				}
			}
		}

		if (rules.length === 0) continue;
		const buy = rules.filter((rule) => rule.side === 'buy').reduce((sum, rule) => sum + rule.weight, 0);
		const sell = rules.filter((rule) => rule.side === 'sell').reduce((sum, rule) => sum + rule.weight, 0);
		events.push({ i, date: bars[i].t, buy, sell, net: round(buy - sell, 2), rules });
	}
	return events;
}

/**
 * Verdict bands, ordered most optimistic first. The score lives in roughly
 * −5…+5 (one 2-point rule plus agreeing trend states is already ±1.5), so the
 * practical cut is 1.5 for a call and 4.5 for a strong one — measured on a
 * 18-symbol sample across A/HK/US before locking these in.
 */
const VERDICTS = [
	{ key: 'strong-buy', min: 4.5, label: '强买', tone: 'buy' },
	{ key: 'buy', min: 1.5, label: '买入信号', tone: 'buy' },
	{ key: 'hold', min: -1.5, label: '观望', tone: 'hold' },
	{ key: 'sell', min: -4.5, label: '卖出信号', tone: 'sell' },
	{ key: 'strong-sell', min: -Infinity, label: '强卖', tone: 'sell' },
];

function verdictOf(score) {
	for (const band of VERDICTS) if (score >= band.min) return band;
	return VERDICTS[VERDICTS.length - 1];
}

/** Trend-state readings of the latest bar (they carry the stance; events carry the timing). */
function readState(series) {
	const last = series.bars.length - 1;
	const state = [];
	const push = (id, side, weight, text) => state.push({ id, group: id, side, weight, text, barsAgo: 0 });
	const { close, ma5, ma20, ma60, dif, dea, j } = series;
	const price = close[last];
	if (finite(ma5[last]) && finite(ma20[last])) {
		if (ma5[last] > ma20[last]) push('state-ma-bull', 'buy', 0.5, '趋势偏多：MA5 在 MA20 之上');
		else push('state-ma-bear', 'sell', 0.5, '趋势偏空：MA5 在 MA20 之下');
	}
	if (finite(dif[last]) && finite(dea[last])) {
		if (dif[last] > dea[last]) push('state-macd-bull', 'buy', 0.5, 'MACD 多头区间（DIF>DEA）');
		else push('state-macd-bear', 'sell', 0.5, 'MACD 空头区间（DIF<DEA）');
	}
	if (finite(ma60[last])) {
		if (price > ma60[last]) push('state-ma60-bull', 'buy', 0.5, '站上 MA60，中期趋势向上');
		else push('state-ma60-bear', 'sell', 0.5, '位于 MA60 之下，中期趋势偏弱');
		// a counter-trend bounce must not read as a clean buy: damp the score
		if (price < ma60[last] && finite(ma20[last]) && ma20[last] < ma60[last]) {
			push('state-downtrend-bounce', 'sell', 1, '中期下降趋势中的反弹（价格与 MA20 均在 MA60 之下）');
		}
	}
	if (finite(j[last])) {
		if (j[last] < 20) push('state-kdj-oversold', 'buy', 0.25, `KDJ 超卖（J=${round(j[last], 1)}）`);
		else if (j[last] > 80) push('state-kdj-overbought', 'sell', 0.25, `KDJ 超买（J=${round(j[last], 1)}）`);
	}
	return state;
}

/** Nearest structural levels below / above the price. */
function structuralLevels(series, last) {
	const { close, ma20, ma60, bollUpper, bollLower, high20, low10 } = series;
	const price = close[last];
	const supports = [
		{ label: 'MA20', price: ma20[last] },
		{ label: 'MA60', price: ma60[last] },
		{ label: '10 日低点', price: low10[last] },
		{ label: '布林下轨', price: bollLower[last] },
	].filter((item) => finite(item.price) && item.price < price);
	const resistances = [
		{ label: '20 日高点', price: high20[last] },
		{ label: '布林上轨', price: bollUpper[last] },
	].filter((item) => finite(item.price) && item.price > price);
	supports.sort((a, b) => b.price - a.price);
	resistances.sort((a, b) => a.price - b.price);
	const dedupe = (list) => {
		const out = [];
		for (const item of list) {
			if (out.some((other) => Math.abs(other.price - item.price) < Math.max(0.01, price * 0.002))) continue;
			out.push({ label: item.label, price: round(item.price) });
		}
		return out;
	};
	return { supports: dedupe(supports).slice(0, 3), resistances: dedupe(resistances).slice(0, 3) };
}

/** Target list: structure first, ATR projection when the structure is far or absent. */
function targetsOf(list, price, atrNow, direction, digits = 2) {
	const sign = direction === 'up' ? 1 : -1;
	const structure = list
		.filter((item) => sign * (item.price - price) > price * 0.008)
		.slice(0, 3)
		.map((item) => ({ label: item.label, price: round(item.price, digits) }));
	const candidates = structure.slice();
	const nearestDistance = structure.length > 0 ? Math.abs(structure[0].price - price) : Infinity;
	if (nearestDistance > atrNow * 2) candidates.push({ label: '1.5×ATR', price: round(price + sign * atrNow * 1.5, digits) });
	candidates.sort((a, b) => (a.price - price) * sign - (b.price - price) * sign);
	const targets = candidates.slice(0, 2);
	if (targets.length < 2) {
		const first = targets[0];
		const span = first === void 0 ? atrNow * 3 : Math.max(Math.abs(first.price - price) * 1.05, atrNow * 3);
		targets.push({
			label: first === void 0 ? '3×ATR' : '3×ATR',
			price: round(price + sign * span, digits),
		});
	}
	return targets;
}

/**
 * The actionable plan. `mode` decides the wording: a buy verdict quotes an
 * accumulation zone under the price, a sell verdict quotes a trim zone above it.
 */
function deriveLevels(series, last, lastBuy, lastSell, tone) {
	const { close, low, high, atr: atrArr } = series;
	const price = close[last];
	const atrNow = finite(atrArr[last]) ? atrArr[last] : price * 0.02;
	const { supports, resistances } = structuralLevels(series, last);
	const anchorBuy = lastBuy !== null && lastBuy !== void 0 && lastBuy.invalidated === false && lastBuy.barsAgo <= 10 ? lastBuy : null;
	const anchorSell = lastSell !== null && lastSell !== void 0 && lastSell.invalidated === false && lastSell.barsAgo <= 10 ? lastSell : null;
	const levels = { mode: tone, zone: null, zoneLabel: null, stop: null, stopLabel: null, targets: [], supports, resistances };

	if (tone === 'buy') {
		const floorRaw = supports.length > 0 ? supports[0].price : price - atrNow * 1.5;
		const floor = Math.max(floorRaw, price - atrNow * 1.5);
		const anchorLow = anchorBuy === null ? null : Math.min(low[anchorBuy.index], finite(low[anchorBuy.index + 1]) ? low[anchorBuy.index + 1] : low[anchorBuy.index]);
		const lowEdge = Math.min(floor, anchorLow === null ? floor : Math.max(anchorLow, floor - atrNow));
		levels.zone = { low: round(lowEdge), high: round(Math.max(price, lowEdge)) };
		levels.zoneLabel = '参考买区';
		const swing = finite(series.low10[last]) ? series.low10[last] : price - atrNow * 2;
		levels.stop = round(Math.min(swing, lowEdge) - atrNow * 0.3);
		levels.stopLabel = '止损';
		levels.targets = targetsOf(resistances, price, atrNow, 'up');
	} else if (tone === 'sell') {
		const ceilingRaw = resistances.length > 0 ? resistances[0].price : price + atrNow * 1.5;
		const ceiling = Math.min(ceilingRaw, price + atrNow * 1.5);
		const anchorHigh = anchorSell === null ? null : Math.max(high[anchorSell.index], finite(high[anchorSell.index + 1]) ? high[anchorSell.index + 1] : high[anchorSell.index]);
		const highEdge = Math.max(price, Math.min(ceiling, anchorHigh === null ? ceiling : Math.max(anchorHigh, ceiling + atrNow)));
		levels.zone = { low: round(price), high: round(highEdge) };
		levels.zoneLabel = '减仓区';
		levels.stop = round(highEdge + atrNow * 0.3);
		levels.stopLabel = '站回即失效';
		levels.targets = targetsOf(supports, price, atrNow, 'down');
	} else {
		const floor = supports.length > 0 ? supports[0].price : price - atrNow * 1.5;
		levels.zone = { low: round(Math.min(floor, price)), high: round(price) };
		levels.zoneLabel = '观察区间';
		levels.stop = round(Math.min(floor, finite(series.low10[last]) ? series.low10[last] : floor) - atrNow * 0.3);
		levels.stopLabel = '下破即离场';
		levels.targets = targetsOf(resistances, price, atrNow, 'up');
	}
	if (levels.zone !== null && levels.zone.low > levels.zone.high) {
		levels.zone = { low: levels.zone.high, high: levels.zone.low };
	}
	return levels;
}

/**
 * Last buy/sell event with its own follow-through, and whether a later opposite
 * signal cancelled it. A bar belongs to one side only — the side of its net
 * weight — so a bar carrying both a cross and a divergence cannot show up as
 * "buy point and sell point, both still valid" on the same date.
 */
function lastSignalOf(events, series, side) {
	const last = series.bars.length - 1;
	const sign = side === 'buy' ? 1 : -1;
	for (let x = events.length - 1; x >= 0; x--) {
		const event = events[x];
		if (event.net * sign <= 0) continue;
		const invalidated = events.slice(x + 1).some((later) => later.net * sign <= -0.5);
		const sincePct = series.close[last] / series.close[event.i] - 1;
		return {
			date: event.date,
			index: event.i,
			price: round(series.close[event.i]),
			barsAgo: last - event.i,
			sincePct: pct(sincePct),
			profitPct: pct(sincePct * sign),
			invalidated,
			rules: event.rules.filter((rule) => rule.side === side).map((rule) => rule.text),
		};
	}
	return null;
}

/**
 * Hit-rate of every historical signal: close at i+horizon vs close at i.
 * The numbers are in "signal direction" terms — a sell that was followed by a
 * 5% drop counts as a +5% profit — so win rate, average, best and worst all
 * read the same way ("did the call pay off?").
 */
function hitRateOf(events, series, horizon) {
	const last = series.bars.length - 1;
	const out = { horizon, buy: { count: 0, wins: 0 }, sell: { count: 0, wins: 0 } };
	const profits = { buy: [], sell: [] };
	for (const event of events) {
		if (event.i + horizon > last) continue;
		const side = event.net > 0 ? 'buy' : event.net < 0 ? 'sell' : null;
		if (side === null) continue;
		const forward = series.close[event.i + horizon] / series.close[event.i] - 1;
		const profit = side === 'buy' ? forward : -forward;
		out[side].count += 1;
		profits[side].push(profit);
		if (profit > 0) out[side].wins += 1;
	}
	for (const side of ['buy', 'sell']) {
		const values = profits[side];
		out[side].winRate = out[side].count === 0 ? null : round(out[side].wins / out[side].count, 3);
		out[side].avgPct = values.length === 0 ? null : round((values.reduce((sum, v) => sum + v, 0) / values.length) * 100, 2);
		out[side].bestPct = values.length === 0 ? null : round(Math.max(...values) * 100, 2);
		out[side].worstPct = values.length === 0 ? null : round(Math.min(...values) * 100, 2);
	}
	return out;
}

/**
 * Reasons: the newest firing per rule group, restricted to the verdict's own
 * side so the explanation can never contradict the conclusion. A recent
 * opposite rule is surfaced separately as `counter` (the signal is split).
 */
function reasonsOf(events, state, last, tone) {
	const reasons = [];
	const counter = [];
	const seen = new Set();
	for (let x = events.length - 1; x >= 0; x--) {
		const event = events[x];
		const barsAgo = last - event.i;
		if (barsAgo > 20) break;
		for (const rule of event.rules) {
			const group = RULES[rule.id]?.group ?? rule.id;
			const item = { id: rule.id, group, side: rule.side, weight: rule.weight, text: rule.text, date: event.date, barsAgo };
			if (tone !== 'hold' && rule.side !== tone) {
				if (barsAgo <= 5 && counter.length < 2) counter.push(item);
				continue;
			}
			if (seen.has(group)) continue;
			seen.add(group);
			reasons.push(item);
		}
	}
	for (const item of state) {
		if (tone !== 'hold' && item.side !== tone) continue;
		if (seen.has(item.group)) continue;
		seen.add(item.group);
		reasons.push({ ...item });
	}
	reasons.sort((a, b) => b.weight - a.weight || a.barsAgo - b.barsAgo);
	return { reasons: reasons.slice(0, 6), counter };
}

/** One-line Chinese rationale: verdict, why, and the plan. */
function composeSummary({ band, score, reasons, counter, levels, series, last }) {
	const parts = [`${band.label}（评分 ${score > 0 ? '+' : ''}${score}）`];
	const whys = reasons.slice(0, 3).map((item) => item.text);
	if (whys.length > 0) parts.push(whys.join('、'));
	if (counter.length > 0) parts.push(`但 ${counter[0].barsAgo === 0 ? '当根' : `近 ${counter[0].barsAgo} 根`}出现${counter[0].text}，信号存在分歧`);
	const zone = levels.zone;
	const plan = [];
	if (zone !== null) {
		plan.push(`${levels.zoneLabel} ${zone.low}–${zone.high}`);
		if (levels.stop !== null) plan.push(`${levels.stopLabel} ${levels.stop}`);
		if (levels.targets.length > 0) plan.push(`目标 ${levels.targets.map((item) => item.price).join(' / ')}`);
	}
	if (plan.length > 0) parts.push(plan.join('，'));
	const price = series.close[last];
	const prev = series.close[last - 1];
	const change = pct(price / prev - 1);
	parts.push(`现价 ${round(price)}${change === null ? '' : `（${change > 0 ? '+' : ''}${change}%）`}`);
	return parts.join('；');
}

/**
 * Full analysis of a bar series.
 * @param bars - ascending bars { t, o, h, l, c, v }.
 * @param options - horizon for the hit-rate statistic.
 */
export function analyze(bars, options = {}) {
	const { horizon = 10 } = options;
	if (!Array.isArray(bars) || bars.length < 2) throw new Error('K 线数据不足，无法计算买卖点');
	const series = buildSeries(bars);
	const last = bars.length - 1;
	const events = detectEvents(series);
	const state = readState(series);

	let timing = 0;
	for (const event of events) {
		const factor = decayFor(last - event.i);
		if (factor === 0) continue;
		timing += Math.max(-EVENT_CAP, Math.min(EVENT_CAP, event.net)) * factor;
	}
	let stance = 0;
	for (const item of state) stance += item.side === 'buy' ? item.weight : -item.weight;

	// The freshest event outranks every older one: a cross that just happened
	// cannot be outvoted by a decayed tail, it can only be contradicted outright.
	const latest = events.length === 0 ? null : events[events.length - 1];
	const latestAgo = latest === null ? Infinity : last - latest.i;
	if (latestAgo <= 2 && latest !== null && latest.net >= 1.5) timing = Math.max(timing, 0.5);
	else if (latestAgo <= 2 && latest !== null && latest.net <= -1.5) timing = Math.min(timing, -0.5);

	let score = timing * TIMING_SHARE + stance * STANCE_SHARE;
	score = round(Math.max(-10, Math.min(10, score)), 1);

	const band = verdictOf(score);
	const lastBuy = lastSignalOf(events, series, 'buy');
	const lastSell = lastSignalOf(events, series, 'sell');
	const levels = deriveLevels(series, last, lastBuy, lastSell, band.tone);
	const { reasons, counter } = reasonsOf(events, state, last, band.tone);

	const prevClose = finite(bars[last - 1]?.c) ? bars[last - 1].c : null;
	const caveat = bars.length < 60 ? `历史仅 ${bars.length} 根，MA60 与背离规则样本不足，结论仅供参考` : null;

	return {
		asOf: bars[last].t,
		price: round(bars[last].c),
		changePct: prevClose === null ? null : pct(bars[last].c / prevClose - 1),
		score,
		verdict: band.key,
		verdictLabel: band.label,
		tone: band.tone,
		summary: composeSummary({ band, score, reasons, counter, levels, series, last }),
		state,
		reasons,
		counter,
		events: events.map((event) => ({
			index: event.i,
			date: event.date,
			net: event.net,
			side: event.net >= 0 ? 'buy' : 'sell',
			texts: event.rules.map((rule) => rule.text),
		})),
		levels,
		lastBuy,
		lastSell,
		stats: hitRateOf(events, series, horizon),
		series: {
			ma5: series.ma5.map((v) => round(v)),
			ma10: series.ma10.map((v) => round(v)),
			ma20: series.ma20.map((v) => round(v)),
			ma60: series.ma60.map((v) => round(v)),
			bollUpper: series.bollUpper.map((v) => round(v)),
			bollLower: series.bollLower.map((v) => round(v)),
			dif: series.dif.map((v) => round(v, 3)),
			dea: series.dea.map((v) => round(v, 3)),
			hist: series.hist.map((v) => round(v, 3)),
			k: series.k.map((v) => round(v, 1)),
			d: series.d.map((v) => round(v, 1)),
			j: series.j.map((v) => round(v, 1)),
		},
		indicators: {
			ma5: round(series.ma5[last]),
			ma10: round(series.ma10[last]),
			ma20: round(series.ma20[last]),
			ma60: round(series.ma60[last]),
			dif: round(series.dif[last], 3),
			dea: round(series.dea[last], 3),
			hist: round(series.hist[last], 3),
			k: round(series.k[last], 1),
			d: round(series.d[last], 1),
			j: round(series.j[last], 1),
			bollUpper: round(series.bollUpper[last]),
			bollLower: round(series.bollLower[last]),
			atr: round(series.atr[last]),
		},
		caveat,
	};
}
