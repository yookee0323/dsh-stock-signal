/**
 * K-line acquisition: EastMoney only (it covers A-share, HK and US, and returns
 * the instrument name in the same response, so one request answers both
 * "what is this symbol" and "what did it do").
 *
 * US tickers need an exchange prefix (105 NASDAQ / 106 NYSE / 107 AMEX) that the
 * user never types; the suggest endpoint resolves it once and it is cached for
 * the process lifetime.
 */

import { fetchJson } from './http.js';
import { eastmoneySecid, marketOfSymbol, normalizeSymbol, parseSuggest, US_MARKET_PREFIXES } from './normalize.js';

const EM_KLINE = 'https://push2his.eastmoney.com/api/qt/stock/kline/get';
const EM_SUGGEST = 'https://searchapi.eastmoney.com/api/suggest/get';
const SUGGEST_TOKEN = 'D43BF722C8E33BDC906FB84D85E326E8';
const KLINE_UT = 'fa5fd1943c7b386f172d6893dbfba10b';

/** Bar-count window the upstream and the UI agree on. */
export const BAR_LIMITS = { min: 60, max: 500, default: 240 };

const KLT = { day: '101', week: '102', month: '103' };

/** Client-side cache TTL per period: intraday prices must not be stale, history may be. */
const TTL_MS = { day: 45_000, week: 300_000, month: 900_000 };

/** A malformed request (bad period/count) — distinct from upstream failures. */
export class RequestError extends Error {
	constructor(code, message) {
		super(message);
		this.name = 'RequestError';
		this.code = code;
	}
}

const klineCache = new Map();
const usSecidCache = new Map();

/** Clear every cache (tests, or a manual refresh that must bypass TTL). */
export function clearCaches() {
	klineCache.clear();
	usSecidCache.clear();
}

export function normalizePeriod(period) {
	const value = String(period ?? 'day').trim().toLowerCase();
	if (!Object.hasOwn(KLT, value)) throw new RequestError('PERIOD_INVALID', `周期只能是 day / week / month，收到 ${String(period)}`);
	return value;
}

export function normalizeCount(count) {
	if (count === null || count === void 0 || count === '') return BAR_LIMITS.default;
	const value = Math.trunc(Number(count));
	if (!Number.isFinite(value)) throw new RequestError('COUNT_INVALID', `K 线根数必须是数字，收到 ${String(count)}`);
	return Math.max(BAR_LIMITS.min, Math.min(BAR_LIMITS.max, value));
}

function klineUrl(secid, period, count, fqt = 1) {
	const fields1 = 'f1,f2,f3,f4,f5,f6';
	const fields2 = 'f51,f52,f53,f54,f55,f56,f57,f59,f61';
	return `${EM_KLINE}?ut=${KLINE_UT}&fields1=${fields1}&fields2=${fields2}&secid=${secid}&klt=${KLT[period]}&fqt=${fqt}&lmt=${count}&end=20500101`;
}

/**
 * Front-adjusted (前复权) closes can turn negative once enough dividends have
 * been subtracted — a 20-year monthly series of a high-dividend stock does it.
 * Such bars are unusable (returns and ATR explode), so the caller retries with
 * backward adjustment (后复权), which stays positive by construction.
 */
function hasInvalidPrice(bars) {
	return bars.some((bar) => ![bar.o, bar.c, bar.h, bar.l].every((value) => Number.isFinite(value) && value > 0));
}

async function fetchParsed(secid, period, count, fqt, options) {
	try {
		const payload = await fetchJson(klineUrl(secid, period, count, fqt), { timeoutMs: options.timeoutMs, fetchImpl: options.fetchImpl });
		return parseKline(payload);
	} catch (error) {
		return { failed: error };
	}
}

/** Latest unadjusted close, used to rescale a back-adjusted series to today's price level. */
async function latestRealClose(secid, options) {
	const parsed = await fetchParsed(secid, 'day', 2, 0, options);
	if (parsed === null || parsed.failed !== void 0 || parsed.bars.length === 0) return null;
	const bars = parsed.bars.slice().sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
	const last = bars[bars.length - 1];
	return Number.isFinite(last.c) && last.c > 0 ? last.c : null;
}

/**
 * Back-adjusted prices can be far above today's level (20 years of splits on
 * AAPL reads as $82k). Dividing the whole series by one constant keeps every
 * ratio — returns, crossovers, ATR relative to price — unchanged while the
 * panel still shows a price a human recognizes.
 */
function rescaleBars(bars, factor) {
	if (!(factor > 0) || !Number.isFinite(factor)) return;
	for (const bar of bars) {
		bar.o = bar.o * factor;
		bar.c = bar.c * factor;
		bar.h = bar.h * factor;
		bar.l = bar.l * factor;
	}
}

function suggestUrl(query, limit) {
	return `${EM_SUGGEST}?input=${encodeURIComponent(query)}&type=14&token=${SUGGEST_TOKEN}&count=${limit}`;
}

/**
 * Symbol/fuzzy search over A-share, HK and US instruments.
 * @returns [{ symbol, name, kind, quoteId }]
 */
export async function searchInstruments(query, limit = 12, options = {}) {
	const text = String(query ?? '').trim();
	if (text === '') return [];
	const payload = await fetchJson(suggestUrl(text, Math.max(1, Math.min(30, limit))), { timeoutMs: options.timeoutMs ?? 6000, fetchImpl: options.fetchImpl });
	const items = parseSuggest(payload, limit);
	// put exact ticker/code hits first: typing "600519" must not bury it
	const lower = text.toLowerCase();
	const exact = items.filter((item) => item.symbol.toLowerCase() === lower || item.symbol.slice(2).toLowerCase() === lower);
	const rest = items.filter((item) => !exact.includes(item));
	return [...exact, ...rest];
}

const KLINE_ROW = (row) => String(row).split(',');

function parseKline(payload) {
	const data = payload?.data;
	if (data === void 0 || data === null) return null;
	const rows = Array.isArray(data.klines) ? data.klines : [];
	const bars = [];
	for (const row of rows) {
		const parts = KLINE_ROW(row);
		if (parts.length < 6) continue;
		const [t, open, close, high, low, volume] = parts;
		const bar = { t, o: Number(open), c: Number(close), h: Number(high), l: Number(low), v: Number(volume) };
		if (![bar.o, bar.c, bar.h, bar.l].every((value) => Number.isFinite(value))) continue;
		if (!Number.isFinite(bar.v)) bar.v = 0;
		bars.push(bar);
	}
	return {
		name: typeof data.name === 'string' ? data.name : null,
		code: typeof data.code === 'string' ? data.code : null,
		bars,
	};
}

/** Ascending, de-duplicated, tail-trimmed. */
function tidyBars(bars, count) {
	bars.sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
	const out = [];
	for (const bar of bars) {
		const prev = out[out.length - 1];
		if (prev !== void 0 && prev.t === bar.t) out[out.length - 1] = bar;
		else out.push(bar);
	}
	return out.length > count ? out.slice(out.length - count) : out;
}

/**
 * Resolve the venue prefix of a US ticker (105/106/107) once per process.
 * @returns the full secid, or null when the resolver cannot decide.
 */
async function resolveUsSecid(symbol, options) {
	const ticker = symbol.slice(2).toUpperCase();
	const cached = usSecidCache.get(ticker);
	if (cached !== void 0) return cached;
	try {
		const items = await searchInstruments(ticker, 10, options);
		const hit = items.find((item) => item.symbol === symbol) ?? items.find((item) => item.kind === 'stock' && item.symbol.slice(2).toUpperCase() === ticker);
		if (hit !== void 0) {
			usSecidCache.set(ticker, hit.quoteId);
			return hit.quoteId;
		}
	} catch {
		// resolver is best-effort: the venue probe below still gets a chance
	}
	return null;
}

/**
 * Fetch a bar series for any supported symbol.
 * @param request - { input, period, count, fetchImpl, timeoutMs, fresh }.
 * @returns { symbol, market, code, display, name, period, count, source, bars }
 */
export async function fetchHistory(request) {
	const { input, fetchImpl, timeoutMs = 9000, fresh = false } = request;
	const period = normalizePeriod(request.period);
	const count = normalizeCount(request.count);
	const instrument = normalizeSymbol(input);
	const { symbol, market } = instrument;

	let secid = eastmoneySecid(symbol);
	if (secid === null && market === 'us') secid = await resolveUsSecid(symbol, { fetchImpl, timeoutMs });

	const cacheKey = `${secid ?? symbol}|${period}|${count}`;
	if (!fresh) {
		const cached = klineCache.get(cacheKey);
		if (cached !== void 0 && Date.now() - cached.at < TTL_MS[period]) return { ...cached.value, cached: true };
	}

	const candidates = secid === null ? US_MARKET_PREFIXES.map((hint) => eastmoneySecid(symbol, hint)) : [secid];
	let lastError = null;
	for (const candidate of candidates) {
		if (candidate === null) continue;
		let parsed = await fetchParsed(candidate, period, count, 1, { fetchImpl, timeoutMs });
		if (parsed !== null && parsed.failed !== void 0) {
			lastError = parsed.failed;
			continue;
		}
		let adjust = 'qfq';
		if (parsed !== null && hasInvalidPrice(parsed.bars)) {
			const hfq = await fetchParsed(candidate, period, count, 2, { fetchImpl, timeoutMs });
			if (hfq !== null && hfq.failed === void 0 && hfq.bars.length >= 5 && !hasInvalidPrice(hfq.bars)) {
				parsed = hfq;
				adjust = 'hfq';
				const real = await latestRealClose(candidate, { fetchImpl, timeoutMs });
				const ordered = hfq.bars.slice().sort((a, b) => (a.t < b.t ? -1 : a.t > b.t ? 1 : 0));
				const hfqLast = ordered[ordered.length - 1].c;
				if (real !== null && hfqLast > 0) {
					rescaleBars(hfq.bars, real / hfqLast);
					adjust = 'hfq-scaled';
				}
			}
		}
		if (parsed === null || parsed.bars.length < 5) {
			lastError = new Error(`${symbol} 没有返回 K 线数据（代码是否正确？市场是否已开市？）`);
			continue;
		}
		if (market === 'us') usSecidCache.set(symbol.slice(2).toUpperCase(), candidate);
		const bars = tidyBars(parsed.bars, count);
		// EastMoney reports A-share volume in lots (手); the panel shows shares.
		if (market === 'cn') for (const bar of bars) bar.v *= 100;
		const value = {
			symbol,
			market,
			code: instrument.code,
			display: instrument.display,
			name: parsed.name ?? instrument.display,
			period,
			count: bars.length,
			source: 'eastmoney',
			adjust,
			secid: candidate,
			fetchedAt: new Date().toISOString(),
			bars,
		};
		klineCache.set(cacheKey, { at: Date.now(), value });
		return { ...value, cached: false };
	}
	throw lastError ?? new Error(`无法获取 ${symbol} 的行情数据`);
}

/** Whether a symbol string can be resolved without network (used by the panel's quick validation). */
export function looksResolvable(input) {
	try {
		normalizeSymbol(input);
		return true;
	} catch {
		return false;
	}
}

export { marketOfSymbol };
