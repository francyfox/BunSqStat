import { describe, expect, test } from "bun:test";
import { isSearchSyntaxError } from "./errors";

describe("isSearchSyntaxError", () => {
	test.each([
		"Syntax error at offset 31 near 21.14",
		"Unknown argument ` DESC` at position 3 for <main>",
		"Property `nosuchfield` not loaded nor in schema",
	])("recognizes the RediSearch message: %s", (message) => {
		expect(isSearchSyntaxError(new Error(message))).toBe(true);
	});

	test.each([
		"connect ECONNREFUSED 127.0.0.1:6379",
		"WRONGPASS invalid username-password pair",
		"Connection closed",
	])("a real server failure stays a failure: %s", (message) => {
		expect(isSearchSyntaxError(new Error(message))).toBe(false);
	});

	test("anything that is not an Error", () => {
		expect(isSearchSyntaxError("Syntax error")).toBe(false);
		expect(isSearchSyntaxError(undefined)).toBe(false);
	});
});
