/** The caller sent a search or sort the index can't run. Their input is wrong, not the server. */
export class InvalidSearchError extends Error {
	constructor(message: string) {
		super(message);
		this.name = "InvalidSearchError";
	}
}

/** RediSearch complains about a query or option it can't parse with these messages. */
const SEARCH_SYNTAX_ERROR =
	/syntax error|unknown argument|no such property|not loaded nor in schema|unknown property|invalid (field|query|numeric)/i;

export const isSearchSyntaxError = (error: unknown): error is Error =>
	error instanceof Error && SEARCH_SYNTAX_ERROR.test(error.message);
