/**
 * Upstream HTTP helper: one place for the timeout, the browser-like UA and the
 * error vocabulary the UI surfaces. Node global fetch only (the Host half runs
 * in the Electron-as-node runtime, which has it).
 */

/** A source failure with a stable code. */
export class UpstreamError extends Error {
	/**
	 * @param source - upstream id (eastmoney).
	 * @param code - NETWORK | TIMEOUT | HTTP_STATUS | PARSE | EMPTY.
	 * @param message - human-readable detail.
	 */
	constructor(source, code, message) {
		super(`${source}: ${message}`);
		this.name = 'UpstreamError';
		this.source = source;
		this.code = code;
	}
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) StockSignal/0.1';

/**
 * GET a URL and return the raw body as text.
 * @param url - absolute http(s) URL.
 * @param options - timeout in ms, extra headers, optional fetch override (tests).
 * @returns the decoded body text.
 */
export async function fetchText(url, options = {}) {
	const { timeoutMs = 9000, headers = {}, fetchImpl = globalThis.fetch } = options;
	if (typeof fetchImpl !== 'function') throw new UpstreamError('http', 'NO_FETCH', '当前运行环境没有 fetch');
	const signal = AbortSignal.timeout(timeoutMs);
	let response;
	try {
		response = await fetchImpl(url, {
			method: 'GET',
			redirect: 'follow',
			headers: { 'user-agent': UA, accept: '*/*', ...headers },
			signal,
		});
	} catch (error) {
		const timedOut = signal.aborted;
		throw new UpstreamError('http', timedOut ? 'TIMEOUT' : 'NETWORK', `${hostOf(url)} ${timedOut ? '请求超时' : `连接失败（${String(error?.message ?? error)}）`}`);
	}
	if (!response.ok) throw new UpstreamError('http', 'HTTP_STATUS', `${hostOf(url)} 返回 HTTP ${String(response.status)}`);
	try {
		return await response.text();
	} catch (error) {
		throw new UpstreamError('http', 'NETWORK', `${hostOf(url)} 读取响应失败（${String(error?.message ?? error)}）`);
	}
}

/** GET a URL and parse it as JSON. */
export async function fetchJson(url, options = {}) {
	const text = await fetchText(url, options);
	const trimmed = text.trim();
	if (trimmed === '') throw new UpstreamError('http', 'EMPTY', `${hostOf(url)} 返回空响应`);
	try {
		return JSON.parse(trimmed);
	} catch {
		throw new UpstreamError('http', 'PARSE', `${hostOf(url)} 返回的不是 JSON（${trimmed.slice(0, 60).replace(/\s+/g, ' ')}…）`);
	}
}

function hostOf(url) {
	try {
		return new URL(url).host;
	} catch {
		return 'upstream';
	}
}
