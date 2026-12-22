import { default as mime } from "mime/lite";
import {
	PARSER_ERRORS,
	SQUID_FORMAT_MAP,
	SQUID_LOG_FORMAT_VARIANT,
} from "./consts";
import { TRANSFORMS } from "./transform";
import type { IFormatItem, RestFn, TransformFunction } from "./types";
import { getFileExtensionFromUrl, normalizeFormat } from "./utils";

/**
 * Everything that depends only on the log format, computed once per format
 * so the per-line path does no lookups, regexes or allocations it can avoid.
 */
interface ICacheMapItem {
	/** Output field names, in column order (combined `a/b` tokens already expanded). */
	fields: string[];
	/** Transform resolved per field, so there is no string lookup per line. */
	transforms: (TransformFunction | undefined)[];
	/** Raw whitespace-separated column index -> column holds a combined `a/b` value. */
	combined: boolean[];
	contentTypeIndex: number;
}

export const CACHE_MAP: Map<string, ICacheMapItem> = new Map();

const SQUID_FORMAT_TOKEN_MAP: Map<string, IFormatItem> = new Map(
	SQUID_FORMAT_MAP.map((item) => [item.token, item]),
);

export function findToken(token: string) {
	return SQUID_FORMAT_TOKEN_MAP.get(token) as IFormatItem;
}

export function buildFormat(format: string): ICacheMapItem {
	const cached = CACHE_MAP.get(format);
	if (cached) return cached;

	const combined: boolean[] = [];
	const items: IFormatItem[] = [];

	normalizeFormat(format)
		.split(/ /)
		.forEach((part, index) => {
			const isCombined = part.includes("/");
			const tokens = isCombined
				? part.split("/").map(findToken)
				: [findToken(part)];

			if (tokens.some((token) => !token)) {
				throw new Error(`${PARSER_ERRORS.unexpectedFormat} ${part}`);
			}

			combined[index] = isCombined;
			items.push(...tokens);
		});

	const fields = items.map((item) => item.field);
	const result: ICacheMapItem = {
		fields,
		transforms: items.map((item) =>
			item.transform ? TRANSFORMS[item.transform] : undefined,
		),
		combined,
		contentTypeIndex: fields.indexOf("contentType"),
	};

	CACHE_MAP.set(format, result);

	return result;
}

const isWhitespace = (code: number) => code <= 32;

function skipWhitespace(line: string, index: number): number {
	let i = index;
	while (i < line.length && isWhitespace(line.charCodeAt(i))) i += 1;
	return i;
}

function tokenEnd(line: string, index: number): number {
	let i = index;
	while (i < line.length && !isWhitespace(line.charCodeAt(i))) i += 1;
	return i;
}

/**
 * Adds the token `line[start, end)` to `columns`. A column the format declares
 * as combined (`a/b`) is split on its single slash; with 0 or 2+ slashes it is
 * split on every slash and left to the column-count check to reject.
 */
function pushColumn(
	columns: string[],
	line: string,
	start: number,
	end: number,
	isCombined: boolean | undefined,
) {
	if (!isCombined) {
		columns.push(line.slice(start, end));
		return;
	}

	const slash = line.indexOf("/", start);
	const hasSlash = slash !== -1 && slash < end;
	const second = hasSlash ? line.indexOf("/", slash + 1) : -1;

	if (hasSlash && (second === -1 || second >= end)) {
		columns.push(line.slice(start, slash), line.slice(slash + 1, end));
	} else {
		columns.push(...line.slice(start, end).split("/"));
	}
}

/**
 * Recurses once per token (depth = number of columns, ~10), not per character,
 * so the stack stays shallow whatever the line length. Per-character recursion
 * measured ~28% slower, so character scanning stays in the two small helpers.
 */
function tokenizeFrom(
	line: string,
	index: number,
	column: number,
	combined: boolean[],
	columns: string[],
): string[] {
	const start = skipWhitespace(line, index);
	if (start >= line.length) return columns;

	const end = tokenEnd(line, start);
	pushColumn(columns, line, start, end, combined[column]);

	return tokenizeFrom(line, end, column + 1, combined, columns);
}

/**
 * Splits a line on runs of whitespace (like `line.split(/\s+/)`) and, in the
 * same pass, splits columns that the format declares as combined (`a/b`).
 * Leading whitespace yields a leading empty column, as `split` does; trailing
 * whitespace (e.g. a stray "\r" or "\n") is ignored instead of producing a
 * phantom empty column.
 */
function tokenize(line: string, combined: boolean[]): string[] {
	const leadingEmpty = line.length > 0 && isWhitespace(line.charCodeAt(0));

	return tokenizeFrom(
		line,
		0,
		leadingEmpty ? 1 : 0,
		combined,
		leadingEmpty ? [""] : [],
	);
}

const noRest: RestFn = () => ({});

export function logLineParser(
	line: string,
	rest: RestFn | any = noRest,
	format: string = SQUID_LOG_FORMAT_VARIANT.squid,
) {
	const { fields, transforms, combined, contentTypeIndex } =
		buildFormat(format);

	const columns = tokenize(line, combined);

	if (fields.length !== columns.length) {
		throw new Error(PARSER_ERRORS.combinedSlash);
	}

	const result: Record<string, any> = {};

	for (let i = 0; i < fields.length; i += 1) {
		const field = fields[i] as string;
		const value = columns[i] as string;
		const transform = transforms[i];

		if (transform) {
			result[field] = transform(value);
			continue;
		}

		result[field] = value;

		if (i === contentTypeIndex && value === "-") {
			const extension = getFileExtensionFromUrl(result["url"] || "");
			if (extension) result[field] = mime.getType(extension) || "-";
		}
	}

	const extra = rest(result);

	return extra ? Object.assign(result, extra) : result;
}

export function parse(lines: string[], rest?: RestFn, format?: string) {
	const parsed = new Array(lines.length);

	for (let i = 0; i < lines.length; i += 1) {
		parsed[i] = logLineParser(lines[i] as string, rest, format);
	}

	return parsed;
}
