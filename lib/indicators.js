/**
 * Classic technical indicators, array-aligned with the bar series.
 * Every output array has the same length as the input; positions without a
 * full window are `null` so callers can test "is this value usable" cheaply.
 *
 * Conventions (documented in docs/DETAIL.md):
 * - EMA is seeded with the first finite value.
 * - MACD histogram is 2 × (DIF − DEA), the 通达信/A-share convention.
 * - KDJ seeds K = D = 50 and weights 2/3 previous + 1/3 current.
 * - ATR uses Wilder smoothing seeded with the simple mean of the first window.
 */

/**
 * @param values - input series (finite numbers or null).
 * @param period - window length.
 * @returns simple moving average array.
 */
export function sma(values, period) {
	const n = values.length;
	const out = new Array(n).fill(null);
	if (!Number.isInteger(period) || period <= 0) return out;
	let sum = 0;
	let count = 0;
	for (let i = 0; i < n; i++) {
		const value = values[i];
		if (Number.isFinite(value)) {
			sum += value;
			count += 1;
		}
		if (i >= period) {
			const dropped = values[i - period];
			if (Number.isFinite(dropped)) {
				sum -= dropped;
				count -= 1;
			}
		}
		if (i >= period - 1 && count === period) out[i] = sum / period;
	}
	return out;
}

/**
 * @param values - input series.
 * @param period - smoothing length.
 * @returns exponential moving average array.
 */
export function ema(values, period) {
	const out = new Array(values.length).fill(null);
	if (!Number.isInteger(period) || period <= 0) return out;
	const k = 2 / (period + 1);
	let previous = null;
	for (let i = 0; i < values.length; i++) {
		const value = values[i];
		if (!Number.isFinite(value)) continue;
		previous = previous === null ? value : value * k + previous * (1 - k);
		out[i] = previous;
	}
	return out;
}

/** Population standard deviation of a window ending at `end`. */
function windowStd(values, end, period) {
	let sum = 0;
	for (let i = end - period + 1; i <= end; i++) {
		if (!Number.isFinite(values[i])) return null;
		sum += values[i];
	}
	const mean = sum / period;
	let variance = 0;
	for (let i = end - period + 1; i <= end; i++) variance += (values[i] - mean) ** 2;
	return Math.sqrt(variance / period);
}

/**
 * @param closes - close series.
 * @returns { dif, dea, hist } arrays.
 */
export function macd(closes, fast = 12, slow = 26, signal = 9) {
	const emaFast = ema(closes, fast);
	const emaSlow = ema(closes, slow);
	const dif = closes.map((_, i) => (Number.isFinite(emaFast[i]) && Number.isFinite(emaSlow[i]) ? emaFast[i] - emaSlow[i] : null));
	const dea = ema(dif, signal);
	const hist = dif.map((value, i) => (Number.isFinite(value) && Number.isFinite(dea[i]) ? (value - dea[i]) * 2 : null));
	return { dif, dea, hist };
}

/**
 * @param bars - ascending bars with h/l/c.
 * @returns { k, d, j } arrays.
 */
export function kdj(bars, period = 9, kSmooth = 3, dSmooth = 3) {
	const n = bars.length;
	const k = new Array(n).fill(null);
	const d = new Array(n).fill(null);
	const j = new Array(n).fill(null);
	let prevK = 50;
	let prevD = 50;
	for (let i = 0; i < n; i++) {
		if (i < period - 1) continue;
		let low = Infinity;
		let high = -Infinity;
		for (let x = i - period + 1; x <= i; x++) {
			low = Math.min(low, bars[x].l);
			high = Math.max(high, bars[x].h);
		}
		const rsv = high === low ? 50 : ((bars[i].c - low) / (high - low)) * 100;
		prevK = ((kSmooth - 1) * prevK + rsv) / kSmooth;
		prevD = ((dSmooth - 1) * prevD + prevK) / dSmooth;
		k[i] = prevK;
		d[i] = prevD;
		j[i] = 3 * prevK - 2 * prevD;
	}
	return { k, d, j };
}

/**
 * @param closes - close series.
 * @returns { mid, upper, lower } arrays.
 */
export function boll(closes, period = 20, width = 2) {
	const mid = sma(closes, period);
	const upper = new Array(closes.length).fill(null);
	const lower = new Array(closes.length).fill(null);
	for (let i = 0; i < closes.length; i++) {
		if (!Number.isFinite(mid[i])) continue;
		const std = windowStd(closes, i, period);
		if (std === null) continue;
		upper[i] = mid[i] + width * std;
		lower[i] = mid[i] - width * std;
	}
	return { mid, upper, lower };
}

/**
 * @param bars - ascending bars with h/l/c.
 * @returns average true range array.
 */
export function atr(bars, period = 14) {
	const n = bars.length;
	const out = new Array(n).fill(null);
	if (n === 0) return out;
	const tr = new Array(n).fill(null);
	for (let i = 0; i < n; i++) {
		if (i === 0) {
			tr[i] = bars[i].h - bars[i].l;
			continue;
		}
		const prevClose = bars[i - 1].c;
		tr[i] = Math.max(bars[i].h - bars[i].l, Math.abs(bars[i].h - prevClose), Math.abs(bars[i].l - prevClose));
	}
	if (period <= 0 || period > n) return out;
	let sum = 0;
	for (let i = 0; i < period; i++) sum += tr[i];
	let previous = sum / period;
	out[period - 1] = previous;
	for (let i = period; i < n; i++) {
		previous = (previous * (period - 1) + tr[i]) / period;
		out[i] = previous;
	}
	return out;
}

/**
 * @param values - input series.
 * @param period - window length.
 * @returns the rolling maximum ending at each index (null before the window).
 */
export function rollingMax(values, period) {
	const out = new Array(values.length).fill(null);
	for (let i = period - 1; i < values.length; i++) {
		let best = -Infinity;
		let ok = true;
		for (let x = i - period + 1; x <= i; x++) {
			if (!Number.isFinite(values[x])) {
				ok = false;
				break;
			}
			best = Math.max(best, values[x]);
		}
		if (ok) out[i] = best;
	}
	return out;
}

/**
 * @param values - input series.
 * @param period - window length.
 * @returns the rolling minimum ending at each index (null before the window).
 */
export function rollingMin(values, period) {
	const out = new Array(values.length).fill(null);
	for (let i = period - 1; i < values.length; i++) {
		let best = Infinity;
		let ok = true;
		for (let x = i - period + 1; x <= i; x++) {
			if (!Number.isFinite(values[x])) {
				ok = false;
				break;
			}
			best = Math.min(best, values[x]);
		}
		if (ok) out[i] = best;
	}
	return out;
}
