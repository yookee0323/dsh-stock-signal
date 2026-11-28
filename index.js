/**
 * Host half of the "买卖点" board:
 *  - the `stock_signal` tool, so the agent can read a verdict in chat;
 *  - two same-origin routes under /stock-signal that the panel calls.
 *
 * The plugin is deliberately dependency-free: it only uses node built-ins and
 * the services the loader injects, so a local-directory install never has to
 * resolve a peer package.
 */

import { UpstreamError } from './lib/http.js';
import { SymbolError } from './lib/normalize.js';
import { BAR_LIMITS, RequestError } from './lib/fetch.js';
import { getAnalysis, searchInstruments } from './lib/service.js';

/** Stable Loader identity (must match the bundle patch row). */
export const name = 'stock-signal';

/** Both services are required: without them the plugin has nothing to attach to. */
export const inject = ['tools', 'webServer'];

/** Browser-facing route prefix. */
export const ROUTE_PATH = '/stock-signal';

const PREFIX = `${ROUTE_PATH}/`;

function parametersToJsonSchema(spec) {
	const properties = {};
	const required = [];
	for (const [key, value] of Object.entries(spec ?? {})) {
		const { required: isRequired, ...rest } = value ?? {};
		properties[key] = rest;
		if (isRequired === true) required.push(key);
	}
	return { type: 'object', properties, ...(required.length > 0 ? { required } : {}) };
}

function defineTool(options) {
	const parameters = parametersToJsonSchema(options.parameters);
	const schema = options.output?.schema === void 0 || options.output.schema.type === 'json' ? {} : options.output.schema;
	return {
		name: options.name,
		description: options.description,
		parameters,
		output: { schema, render: (args, value) => options.output.render(args, value) },
		...(options.timeoutMs === void 0 ? {} : { timeoutMs: options.timeoutMs }),
		async execute(args, exec) {
			return await options.execute(args, exec);
		},
	};
}

/** Numbers keep two decimals unless they are sub-unit prices. */
function num(value) {
	if (typeof value === 'number' && Number.isFinite(value)) return value;
	return null;
}

function fmt(value, digits = 2) {
	const n = num(value);
	return n === null ? '—' : n.toFixed(digits);
}

function signed(value, digits = 2) {
	const n = num(value);
	if (n === null) return '—';
	return `${n > 0 ? '+' : ''}${n.toFixed(digits)}`;
}

const CURRENCY_SYMBOL = { CNY: '¥', HKD: 'HK$', USD: '$' };

function periodLabel(period) {
	return { day: '日线', week: '周线', month: '月线' }[period] ?? period;
}

/** Plain-text report the chat shows for one `stock_signal` call. */
export function formatReport(data) {
	const symbol = CURRENCY_SYMBOL[data.currency] ?? '';
	const lines = [];
	lines.push(`${data.symbol} ${data.name ?? ''} · ${periodLabel(data.period)} · 截至 ${data.asOf}`.trim());
	lines.push(`现价 ${symbol}${fmt(data.price)}（${signed(data.changePct)}%）｜评分 ${data.score > 0 ? '+' : ''}${fmt(data.score, 1)} → ${data.verdictLabel}`);
	lines.push('');
	lines.push(`结论：${data.summary}`);
	lines.push('');
	const ind = data.indicators ?? {};
	lines.push('关键指标');
	lines.push(`- 均线 MA5 ${fmt(ind.ma5)} / MA20 ${fmt(ind.ma20)} / MA60 ${fmt(ind.ma60)}`);
	lines.push(`- MACD DIF ${fmt(ind.dif, 3)} DEA ${fmt(ind.dea, 3)} 柱 ${fmt(ind.hist, 3)}｜KDJ K ${fmt(ind.k, 1)} D ${fmt(ind.d, 1)} J ${fmt(ind.j, 1)}`);
	lines.push(`- BOLL 上轨 ${fmt(ind.bollUpper)} / 下轨 ${fmt(ind.bollLower)}｜ATR ${fmt(ind.atr)}`);
	lines.push('');
	const levels = data.levels ?? {};
	const levelBits = [];
	if (levels.zone !== null && levels.zone !== void 0) levelBits.push(`${levels.zoneLabel ?? '区间'} ${fmt(levels.zone.low)}–${fmt(levels.zone.high)}`);
	if (num(levels.stop) !== null) levelBits.push(`${levels.stopLabel ?? '止损'} ${fmt(levels.stop)}`);
	if (Array.isArray(levels.targets) && levels.targets.length > 0) levelBits.push(`目标 ${levels.targets.map((t) => fmt(t.price)).join(' / ')}`);
	if (levelBits.length > 0) lines.push(levelBits.join('｜'));
	if (Array.isArray(levels.supports) && levels.supports.length > 0) lines.push(`支撑：${levels.supports.map((s) => `${s.label} ${fmt(s.price)}`).join('｜')}`);
	if (Array.isArray(levels.resistances) && levels.resistances.length > 0) lines.push(`压力：${levels.resistances.map((s) => `${s.label} ${fmt(s.price)}`).join('｜')}`);
	if (data.lastBuy !== null && data.lastBuy !== void 0) {
		lines.push(`最近买点 ${data.lastBuy.date}（${data.lastBuy.barsAgo} 根前，${fmt(data.lastBuy.price)}，此后按信号方向 ${signed(data.lastBuy.profitPct)}%）${data.lastBuy.invalidated ? '已被反向信号抵消' : '仍有效'}`);
	}
	if (data.lastSell !== null && data.lastSell !== void 0) {
		lines.push(`最近卖点 ${data.lastSell.date}（${data.lastSell.barsAgo} 根前，${fmt(data.lastSell.price)}，此后按信号方向 ${signed(data.lastSell.profitPct)}%）${data.lastSell.invalidated ? '已被反向信号抵消' : '仍有效'}`);
	}
	lines.push('');
	if (Array.isArray(data.reasons) && data.reasons.length > 0) {
		lines.push('触发理由');
		for (const reason of data.reasons) {
			lines.push(`- ${reason.text}${reason.barsAgo === 0 ? '（当根）' : `（${reason.barsAgo} 根前）`}`);
		}
		lines.push('');
	}
	if (Array.isArray(data.counter) && data.counter.length > 0) {
		lines.push('反向信号（说明多空有分歧，别当单边行情追）：');
		for (const item of data.counter) {
			lines.push(`- ${item.text}${item.barsAgo === 0 ? '（当根）' : `（${item.barsAgo} 根前）`}`);
		}
		lines.push('');
	}
	const stats = data.stats;
	if (stats !== void 0 && stats !== null) {
		const buy = stats.buy ?? {};
		const sell = stats.sell ?? {};
		const pctText = (value) => (num(value) === null ? '—' : `${fmt(value, 1)}%`);
		const rate = (value) => (num(value) === null ? '—' : `${Math.round(value * 1000) / 10}%`);
		lines.push(`历史统计（信号后 ${stats.horizon} 根，收益按信号方向计）：买点 ${buy.count ?? 0} 次，胜率 ${rate(buy.winRate)}，均值 ${pctText(buy.avgPct)}；卖点 ${sell.count ?? 0} 次，胜率 ${rate(sell.winRate)}，均值 ${pctText(sell.avgPct)}`);
		lines.push('');
	}
	if (typeof data.caveat === 'string' && data.caveat !== '') lines.push(`注意：${data.caveat}`, '');
	const adjustLabel =
		data.adjust === 'hfq-scaled'
			? '后复权并换算到最新价（长历史前复权价格会失真，比例不变）'
			: data.adjust === 'hfq'
				? '后复权（长历史前复权价格会失真）'
				: '前复权';
	lines.push(`数据：东方财富${adjustLabel} K 线（收盘价，非实时 Level-2）。技术面参考，不构成投资建议。`);
	return lines.join('\n');
}

/** The tool value drops the arrays the panel needs but chat does not. */
function compactValue(data) {
	const { bars, series, events, ...rest } = data;
	return rest;
}

/** Map any failure to a stable HTTP status + code the panel can render. */
function failureOf(error) {
	if (error instanceof SymbolError || error instanceof RequestError) {
		return { status: 400, code: error.code, message: String(error.message) };
	}
	if (error instanceof UpstreamError) {
		return { status: 502, code: error.code, message: String(error.message) };
	}
	return { status: 500, code: 'INTERNAL', message: error instanceof Error ? error.message : String(error) };
}

function json(body, status = 200) {
	return new Response(JSON.stringify(body), {
		status,
		headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
	});
}

/** A cross-site page must not ride this route (it reads no secrets, but keep the door shut). */
function sameOrigin(request) {
	if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
	const host = request.headers.get('host') ?? '';
	for (const header of ['origin', 'referer']) {
		const value = request.headers.get(header);
		if (value === null || value === void 0 || value === '') continue;
		try {
			if (new URL(value).host !== host) return false;
		} catch {
			return false;
		}
	}
	return true;
}

function loggerOf(ctx) {
	try {
		if (typeof ctx.logger === 'function') {
			const logger = ctx.logger('stock-signal');
			if (logger !== void 0 && logger !== null && typeof logger.warn === 'function') return logger;
		}
	} catch {
		// fall through to the console
	}
	return console;
}

/** Build the prefix route handler (exported for tests). */
export function createRouteHandler(log = console) {
	return async function handleResource(request) {
		const url = new URL(request.url, 'http://local');
		if (!sameOrigin(request)) return json({ ok: false, error: { code: 'ORIGIN', message: '仅允许同源请求' } }, 403);
		const tail = url.pathname.startsWith(PREFIX) ? url.pathname.slice(PREFIX.length) : '';
		const params = url.searchParams;
		try {
			if (tail === 'state') {
				const data = await getAnalysis({
					input: params.get('symbol') ?? params.get('input'),
					period: params.get('period'),
					count: params.get('count'),
					fresh: params.get('fresh') === '1',
				});
				return json({ ok: true, data });
			}
			if (tail === 'search') {
				const items = await searchInstruments(params.get('q') ?? '', Number(params.get('limit') ?? 12));
				return json({ ok: true, data: items });
			}
			if (tail === 'health') {
				return json({ ok: true, data: { route: ROUTE_PATH, limits: BAR_LIMITS, now: new Date().toISOString() } });
			}
			return json({ ok: false, error: { code: 'NOT_FOUND', message: `未知接口 ${url.pathname}` } }, 404);
		} catch (error) {
			const failure = failureOf(error);
			if (typeof log.warn === 'function') log.warn('[stock-signal] %s %s: %s', url.pathname, failure.code, failure.message);
			return json({ ok: false, error: { code: failure.code, message: failure.message } }, failure.status);
		}
	};
}

/** Register the tool and the routes against the running services. */
export function apply(ctx) {
	const log = loggerOf(ctx);

	// A small service surface so a future plugin (or a script) can reuse the engine
	// without going through HTTP.
	ctx.provide('stockSignal', { analyze: getAnalysis });

	ctx.effect(
		() =>
			ctx.tools.register(
				defineTool({
					name: 'stock_signal',
					description:
						'查询股票买卖点：用经典技术指标（MA/MACD/KDJ/BOLL/量价/背离）给出当前买入或卖出结论、评分、入场区间、止损与目标价，并统计该标的历史信号胜率。支持 A 股、港股、美股，日线/周线/月线。只读、延时收盘数据，不构成投资建议。',
					parameters: {
						symbol: {
							type: 'string',
							required: true,
							description: '股票代码或名称拼音。A 股：600519、sh600519、贵州茅台；港股：700、hk00700、腾讯；美股：AAPL、usAAPL。',
						},
						period: {
							type: 'string',
							enum: ['day', 'week', 'month'],
							description: 'K 线周期，默认 day（日线）；week=周线、month=月线。',
						},
						count: {
							type: 'integer',
							description: `回看 K 线根数，${BAR_LIMITS.min}–${BAR_LIMITS.max}，默认 ${BAR_LIMITS.default}。`,
						},
					},
					output: {
						schema: { type: 'json' },
						render(_args, value) {
							try {
								return [{ type: 'text', text: formatReport(value) }];
							} catch (error) {
								return [{ type: 'text', text: `买卖点结果渲染失败：${String(error?.message ?? error)}` }];
							}
						},
					},
					timeoutMs: 25000,
					async execute(args) {
						const input = args?.symbol ?? args?.input;
						if (input === void 0 || input === null || String(input).trim() === '') {
							throw new Error('缺少 symbol 参数。示例：stock_signal({ symbol: "600519" })');
						}
						const data = await getAnalysis({ input, period: args?.period, count: args?.count });
						return compactValue(data);
					},
				}),
			),
		'stock-signal: tool',
	);

	const webServer = ctx.get('webServer');
	if (webServer === void 0 || webServer === null) {
		log.warn?.('[stock-signal] webServer 服务缺失，看板路由未注册（工具仍然可用）');
		return;
	}
	const handler = createRouteHandler(log);
	ctx.effect(() => webServer.register({ kind: 'prefix', path: ROUTE_PATH, resource: handler }), 'stock-signal: routes');
}
