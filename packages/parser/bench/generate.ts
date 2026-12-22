/**
 * Deterministic, realistic Squid access-log lines (default `squid` logformat).
 *
 * Cardinality matters for parser benchmarks, so it mirrors real traffic:
 * a small set of clients, a few thousand upstream IPs, a mix of CONNECT/GET/POST,
 * cache results, status codes, and many lines with no content type ("-"),
 * which makes the parser derive it from the URL extension.
 */
export interface GenerateOptions {
	seed?: number;
	clients?: number;
	upstreams?: number;
}

export function generateLines(
	count: number,
	{ seed = 42, clients = 150, upstreams = 3000 }: GenerateOptions = {},
): string[] {
	let state = seed >>> 0;
	const random = () => {
		state = (state * 1664525 + 1013904223) >>> 0;
		return state / 2 ** 32;
	};
	const int = (max: number) => Math.floor(random() * max);
	const pick = <T>(items: readonly T[]): T => items[int(items.length)] as T;

	const hosts = [
		"www.youtube.com",
		"github.com",
		"en.wikipedia.org",
		"static.doubleclick.net",
		"cdn.jsdelivr.net",
		"mtalk.google.com",
		"api.example.org",
		"i.ytimg.com",
		"fonts.gstatic.com",
		"www.cloudflare.com",
	];
	const paths = [
		"/",
		"/index.html",
		"/static/app.js",
		"/img/logo.png",
		"/api/v1/items?id=42&sort=asc",
		"/style.css?v=1.2.3",
		"/download/file.tar.gz",
		"/a/b/c/d/page.php?x=1.5",
		"/watch?v=abcdefghijk",
		"/favicon.ico",
	];
	const results = [
		"TCP_MISS",
		"TCP_HIT",
		"TCP_TUNNEL",
		"TCP_MEM_HIT",
		"TCP_REFRESH_UNMODIFIED",
	];
	const statuses = [200, 200, 200, 200, 204, 301, 304, 403, 404, 500, 503];
	const contentTypes = [
		"text/html",
		"text/javascript",
		"image/png",
		"application/json",
		"-",
		"-",
		"-",
	];
	const users = ["-", "-", "albedo", "crush", "user42"];

	const clientIps = Array.from(
		{ length: clients },
		() => `172.${16 + int(4)}.${int(255)}.${1 + int(254)}`,
	);
	const upstreamIps = Array.from(
		{ length: upstreams },
		() =>
			`${pick([142, 216, 172, 104, 151])}.${int(255)}.${int(255)}.${int(255)}`,
	);

	const lines: string[] = [];
	let timestamp = 1761304528;

	for (let i = 0; i < count; i += 1) {
		timestamp += random() * 0.05;
		const connect = random() < 0.3;
		const host = pick(hosts);
		const method = connect
			? "CONNECT"
			: pick(["GET", "GET", "GET", "POST", "HEAD"]);
		const url = connect ? `${host}:443` : `https://${host}${pick(paths)}`;
		const duration = String(int(3000)).padStart(6, " ");
		const result = connect ? "NONE_NONE" : pick(results);

		lines.push(
			`${timestamp.toFixed(3)} ${duration} ${pick(clientIps)} ${result}/${pick(statuses)} ${int(500000)} ${method} ${url} ${pick(users)} HIER_DIRECT/${pick(upstreamIps)} ${connect ? "-" : pick(contentTypes)}`,
		);
	}

	return lines;
}
