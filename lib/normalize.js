/**
 * Symbol normalization for the three markets, and the EastMoney "secid"
 * mapping every upstream call needs.
 *
 * Canonical shapes (identical to the market-lens vocabulary so a payload from
 * one plugin can be pasted into the other):
 *   sh600519 / sz000001 / bj430047 / hk00700 / usAAPL
 */

/** A rejected input, carrying a stable machine code for the UI. */
export class SymbolError extends Error {
	constructor(code, message) {
		super(message);
		this.name = 'SymbolError';
		this.code = code;
	}
}

export const MARKETS = ['cn', 'hk', 'us'];

/** Market of a canonical symbol: 'cn' | 'hk' | 'us' | null. */
export function marketOfSymbol(symbol) {
	const s = String(symbol ?? '');
	if (/^(sh|sz|bj)\d/.test(s)) return 'cn';
	if (/^hk\d/.test(s)) return 'hk';
	if (/^us[A-Z0-9]/.test(s)) return 'us';
	return null;
}

function instrument(market, code) {
	const bare = String(code);
	const lower = bare.toLowerCase();
	if (market === 'cn') {
		if (!/^[a-z]{2}\d{4,6}$/.test(lower)) throw new SymbolError('SYMBOL_INVALID', `A 股代码格式不对：${bare}`);
		return { symbol: lower, market: 'cn', code: lower.slice(2), display: lower.slice(2) };
	}
	if (market === 'hk') {
		const digits = bare.replace(/\D/g, '');
		if (digits.length === 0 || digits.length > 5) throw new SymbolError('SYMBOL_INVALID', `港股代码格式不对：${bare}`);
		const padded = digits.padStart(5, '0');
		return { symbol: `hk${padded}`, market: 'hk', code: padded, display: padded };
	}
	if (market === 'us') {
		const ticker = bare.toUpperCase();
		if (!/^[A-Z][A-Z0-9.\-]{0,11}$/.test(ticker)) throw new SymbolError('SYMBOL_INVALID', `美股代码格式不对：${bare}`);
		return { symbol: `us${ticker}`, market: 'us', code: ticker, display: ticker };
	}
	throw new SymbolError('SYMBOL_INVALID', `未知市场：${String(market)}`);
}

function guessChinaPrefix(code) {
	if (/^[569]/.test(code)) return 'sh';
	if (/^[48]/.test(code)) return 'bj';
	return 'sz';
}

/**
 * Turn loose user input into a canonical symbol.
 * Accepts 600519 / sh600519 / SH.600519 / sz.000001 / hk700 / 00700 / 700.HK /
 * usAAPL / AAPL / aapl
 */
export function normalizeSymbol(raw) {
	const text = String(raw ?? '').trim();
	if (text === '') throw new SymbolError('SYMBOL_EMPTY', '股票代码不能为空');
	const compact = text.toLowerCase().replace(/[\s,，]/g, '');
	// EastMoney quote ids pasted from anywhere else: 1.600519 / 116.00700 / 105.AAPL
	const venue = /^(\d{1,3})\.([a-z0-9]{1,12})$/.exec(compact);
	if (venue !== null) {
		const [, prefix, body] = venue;
		if (prefix === '1') return instrument('cn', `sh${body}`);
		if (prefix === '0') return instrument('cn', `${guessChinaPrefix(body)}${body}`);
		if (prefix === '116') return instrument('hk', body);
		if (prefix === '105' || prefix === '106' || prefix === '107') return instrument('us', body);
	}
	// 0700.HK / 600519.SH style
	const dotted = /^([a-z0-9]{1,12})\.(hk|us|sh|sz|bj)$/i.exec(compact);
	if (dotted) {
		const [, body, suffix] = dotted;
		const market = suffix.toLowerCase();
		if (market === 'hk') return instrument('hk', body);
		if (market === 'us') return instrument('us', body);
		return instrument('cn', `${market}${body}`);
	}
	// prefixed: sh600519 / hk00700 / usaapl
	const prefixed = /^(sh|sz|bj|hk|us)[.:]?([a-z0-9]{1,12})$/.exec(compact);
	if (prefixed !== null) {
		const [, prefix, body] = prefixed;
		if (prefix === 'hk') return instrument('hk', body);
		if (prefix === 'us') return instrument('us', body);
		return instrument('cn', `${prefix}${body}`);
	}
	if (/^\d{6}$/.test(compact)) return instrument('cn', `${guessChinaPrefix(compact)}${compact}`);
	if (/^\d{1,5}$/.test(compact)) return instrument('hk', compact);
	if (/^[a-z][a-z0-9.\-]{0,11}$/.test(compact)) return instrument('us', compact);
	throw new SymbolError('SYMBOL_INVALID', `无法识别的代码：${text}（示例：600519 / hk00700 / usAAPL）`);
}

/** Canonical symbol for a bare 6-digit A-share code (already-prefixed input passes through). */
export function chinaSymbol(code) {
	const text = String(code ?? '');
	if (/^(sh|sz|bj)\d{6}$/i.test(text)) return text.toLowerCase();
	const bare = text.replace(/\D/g, '');
	if (bare.length !== 6) return null;
	return `${guessChinaPrefix(bare)}${bare}`;
}

/** Known indices: EastMoney quotes them in the dedicated "100." namespace. */
const INDEX_SECIDS = new Map([
	['sh000001', '1.000001'],
	['sz399001', '0.399001'],
	['sz399006', '0.399006'],
	['hkHSI', '100.HSI'],
	['hkHSCEI', '100.HSCEI'],
	['hkHSTECH', '100.HSTECH'],
	['usDJI', '100.DJIA'],
	['usIXIC', '100.NDX'],
	['usINX', '100.SPX'],
]);

/** Reverse map for a "100.*" quote id seen in a suggest response. */
export function indexSymbolOfQuote(quoteId) {
	for (const [symbol, secid] of INDEX_SECIDS) if (secid === quoteId) return symbol;
	return null;
}

/**
 * EastMoney secid. US tickers are ambiguous (105 NASDAQ / 106 NYSE / 107 AMEX)
 * so `marketHint` is required there; everything else maps directly.
 * @returns the secid, or null when a US market hint is still missing.
 */
export function eastmoneySecid(symbol, marketHint = null) {
	const s = String(symbol ?? '');
	const index = INDEX_SECIDS.get(s);
	if (index !== undefined) return index;
	const market = marketOfSymbol(s);
	if (market === 'cn') {
		const code = s.slice(2);
		return `${/^[569]/.test(code) ? 1 : 0}.${code}`;
	}
	if (market === 'hk') return `116.${s.slice(2)}`;
	if (market === 'us') {
		const hint = marketHint === null || marketHint === void 0 || marketHint === '' ? null : String(marketHint);
		return hint === null ? null : `${hint}.${s.slice(2).toUpperCase()}`;
	}
	return null;
}

/** US venue prefixes to try when the suggest resolver is unavailable. */
export const US_MARKET_PREFIXES = ['105', '106', '107'];

/**
 * Flatten an EastMoney suggest response into canonical instruments.
 * Shape: { QuotationCodeTable: { Data: [ { Code, Name, QuoteID, Classify } ] } }
 */
export function parseSuggest(payload, limit = 12) {
	const rows = payload?.QuotationCodeTable?.Data;
	if (!Array.isArray(rows)) return [];
	const out = [];
	const seen = new Set();
	for (const row of rows) {
		if (out.length >= limit) break;
		const quoteId = String(row?.QuoteID ?? '');
		const name = typeof row?.Name === 'string' ? row.Name : '';
		const code = String(row?.Code ?? '');
		const dot = quoteId.indexOf('.');
		if (dot < 0 || code === '') continue;
		const venue = quoteId.slice(0, dot);
		let symbol = null;
		let kind = 'stock';
		if (venue === '1' || venue === '0') {
			symbol = chinaSymbol(code);
			if (symbol === null) continue;
			// the "0." namespace also holds BJ codes, which chinaSymbol resolves by prefix
		} else if (venue === '116') {
			symbol = /^\d{1,5}$/.test(code) ? `hk${code.padStart(5, '0')}` : null;
		} else if (venue === '105' || venue === '106' || venue === '107') {
			symbol = `us${code.toUpperCase()}`;
		} else if (venue === '100') {
			symbol = indexSymbolOfQuote(quoteId);
			kind = 'index';
		}
		if (symbol === null || seen.has(symbol)) continue;
		seen.add(symbol);
		out.push({ symbol, name, kind, quoteId });
	}
	return out;
}
