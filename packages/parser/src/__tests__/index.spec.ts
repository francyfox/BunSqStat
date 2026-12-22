import { describe, expect, test } from "bun:test";
import { PARSER_ERRORS } from "../consts";
import { DEFAULT_LOGS_RESULT, MOCK_DEFAULT_LOGS } from "../mock";
import { logLineParser, parse } from "../parser";
import { getFileExtensionFromUrl } from "../utils";

const LINE =
	"1758882992.020    296 172.18.0.1 NONE_NONE/200 0 CONNECT https://static.doubleclick.net/instream/ad_status.js - HIER_DIRECT/216.58.211.238 -";

describe("Log parsing:", () => {
	test("Should parse access log line", async () => {
		const parsed = parse([LINE], (i): any => {
			return {
				from: "o",
			};
		});

		expect(JSON.stringify(parsed[0])).toBe(
			'{"timestamp":"1758882992020","duration":"296","clientIP":"172_18_0_1","resultType":"NONE_NONE","resultStatus":"200","bytes":"0","method":"CONNECT","url":"https://static.doubleclick.net/instream/ad_status.js","user":"-","hierarchyType":"HIER_DIRECT","serverIP":"216_58_211_238","contentType":"text/javascript","from":"o"}',
		);
	});

	test("Should parse the mock logs", () => {
		expect(parse(MOCK_DEFAULT_LOGS).slice(0, 4)).toEqual(DEFAULT_LOGS_RESULT);
	});

	test("Should keep the line order", () => {
		const parsed = parse(MOCK_DEFAULT_LOGS);

		expect(parsed.map((i) => i.timestamp)).toEqual(
			MOCK_DEFAULT_LOGS.map((l) =>
				String(Math.round(Number.parseFloat(l) * 1000)),
			),
		);
	});

	test("rest callback sees parsed fields and can override them", () => {
		const [item] = parse([LINE], (i: any) => ({
			domain: `d:${i.method}`,
			user: "overridden",
		}));

		expect(item.domain).toBe("d:CONNECT");
		expect(item.user).toBe("overridden");
		expect(Object.keys(item).slice(0, 3)).toEqual([
			"timestamp",
			"duration",
			"clientIP",
		]);
	});

	test("Should parse a custom subset format", () => {
		const [item] = parse(
			["10.0.0.1 http://a.com/x.js text/javascript"],
			undefined,
			"%>a %ru %mt",
		);

		expect(item).toEqual({
			clientIP: "10_0_0_1",
			url: "http://a.com/x.js",
			contentType: "text/javascript",
		});
	});
});

describe("Whitespace handling:", () => {
	const expected = parse([LINE])[0];

	test("tabs and repeated spaces separate columns", () => {
		expect(parse([LINE.replace(/ +/g, "\t")])[0]).toEqual(expected);
	});

	test("trailing space, \\r and \\n are ignored", () => {
		for (const suffix of [" ", "\r", "\n", "\r\n", "  \t"]) {
			expect(parse([LINE + suffix])[0]).toEqual(expected);
		}
	});

	test("leading whitespace adds an empty column and is rejected", () => {
		expect(() => parse([` ${LINE}`])).toThrow(PARSER_ERRORS.combinedSlash);
	});
});

describe("Malformed lines:", () => {
	test("missing columns throw", () => {
		expect(() => parse([LINE.split(" ").slice(0, -3).join(" ")])).toThrow(
			PARSER_ERRORS.combinedSlash,
		);
	});

	test("extra slash in a combined column throws", () => {
		expect(() =>
			parse([LINE.replace("NONE_NONE/200", "NONE/NONE/200")]),
		).toThrow(PARSER_ERRORS.combinedSlash);
	});

	test("missing slash in a combined column throws", () => {
		expect(() =>
			parse([LINE.replace("NONE_NONE/200", "NONE_NONE200")]),
		).toThrow(PARSER_ERRORS.combinedSlash);
	});

	test("empty line throws", () => {
		expect(() => logLineParser("")).toThrow(PARSER_ERRORS.combinedSlash);
	});

	test("unknown format token throws", () => {
		expect(() => parse([LINE], undefined, "%nonexistent %zz")).toThrow(
			PARSER_ERRORS.unexpectedFormat,
		);
	});
});

describe("Content type from extension:", () => {
	test("derived from the URL when the log has none", () => {
		const [item] = parse([
			"1761304528.333    133 172.20.0.1 TCP_MISS/200 570 GET https://a.com/img/logo.png - HIER_DIRECT/1.2.3.4 -",
		]);

		expect(item.contentType).toBe("image/png");
	});

	test("kept when the log already has one", () => {
		const [item] = parse([
			"1761304528.333    133 172.20.0.1 TCP_MISS/200 570 GET https://a.com/logo.png - HIER_DIRECT/1.2.3.4 text/plain",
		]);

		expect(item.contentType).toBe("text/plain");
	});

	test("stays '-' for an unknown extension or none", () => {
		for (const url of ["https://a.com/file.zzzz", "https://a.com/noext"]) {
			const [item] = parse([
				`1761304528.333    133 172.20.0.1 TCP_MISS/200 570 GET ${url} - HIER_DIRECT/1.2.3.4 -`,
			]);

			expect(item.contentType).toBe("-");
		}
	});
});

describe("getFileExtensionFromUrl:", () => {
	test.each([
		["https://a.com/x.js", "js"],
		["https://a.com/x.tar.gz", "gz"],
		["https://a.com/style.css?v=1.2.3", "3"],
		["https://a.com/a/b/page.php?x=1.5", "5"],
		["https://a.com/path.with.dots/file", "dots"],
		["no-dots-here", null],
		["trailing.", null],
		["", null],
	])("%s => %s", (url, expected) => {
		expect(getFileExtensionFromUrl(url)).toBe(expected);
	});

	test("matches the original regex implementation", () => {
		const original = (url: string) =>
			url.match(/(?<=\.)[a-zA-Z0-9]+/gm)?.pop() ?? null;

		for (const url of [
			"https://a.com/x.js",
			"a.b.c.d",
			"x.-y",
			".hidden",
			"a..b",
			"file.é",
			"https://a.com/?q=a.b&r=c.d#frag.ment",
		]) {
			expect(getFileExtensionFromUrl(url)).toBe(original(url));
		}
	});
});
