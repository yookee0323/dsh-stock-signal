/**
 * Composition layer: one call that fetches bars and returns the analyzed
 * payload both the tool and the panel consume, so they can never disagree.
 */

import { fetchHistory, searchInstruments } from './fetch.js';
import { analyze } from './signals.js';

const CURRENCY = { cn: 'CNY', hk: 'HKD', us: 'USD' };

/**
 * @param request - { input, period, count, fresh, horizon }.
 * @returns the full panel payload: history + analysis + currency.
 */
export async function getAnalysis(request = {}) {
	const history = await fetchHistory({
		input: request.input,
		period: request.period,
		count: request.count,
		fresh: request.fresh,
		fetchImpl: request.fetchImpl,
		timeoutMs: request.timeoutMs,
	});
	const result = analyze(history.bars, { horizon: request.horizon ?? 10 });
	return {
		...history,
		...result,
		currency: CURRENCY[history.market] ?? 'CNY',
	};
}

export { searchInstruments };
