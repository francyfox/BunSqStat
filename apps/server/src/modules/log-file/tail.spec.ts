import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
	appendFile,
	mkdtemp,
	rename,
	rm,
	truncate,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	FileTailer,
	type TailLine,
	type TailOptions,
	type TailState,
} from "./tail";

let dir: string;
let path: string;

beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "bunsqstat-tail-"));
	path = join(dir, "access.log");
});

afterEach(async () => {
	await rm(dir, { recursive: true, force: true });
});

/** A tailer wired to in-memory state; `lines` collects delivered text in order. */
function setup(
	overrides: Partial<TailOptions> = {},
	state: { current: TailState | null } = { current: null },
) {
	const lines: string[] = [];
	const batches: TailLine[][] = [];
	const errors: unknown[] = [];

	const tailer = new FileTailer({
		path,
		loadState: async () => state.current,
		saveState: async (s) => {
			state.current = { ...s };
		},
		onLines: async (batch) => {
			batches.push(batch);
			lines.push(...batch.map((l) => l.text));
		},
		onError: (e) => errors.push(e),
		...overrides,
	});

	return { tailer, lines, batches, errors, state };
}

describe("FileTailer: where it starts", () => {
	test("ignores existing content and delivers only what is appended (default)", async () => {
		await writeFile(path, "old1\nold2\n");
		const { tailer, lines } = setup();

		await tailer.poll();
		expect(lines).toEqual([]);

		await appendFile(path, "new1\nnew2\n");
		await tailer.poll();
		expect(lines).toEqual(["new1", "new2"]);
		await tailer.stop();
	});

	test("fromStart delivers the existing content", async () => {
		await writeFile(path, "old1\nold2\n");
		const { tailer, lines } = setup({ fromStart: true });

		await tailer.poll();
		expect(lines).toEqual(["old1", "old2"]);
		await tailer.stop();
	});

	test("a file created after start is read from its first byte", async () => {
		const { tailer, lines } = setup();

		await tailer.poll(); // no file yet
		await writeFile(path, "first\nsecond\n");
		await tailer.poll();

		expect(lines).toEqual(["first", "second"]);
		await tailer.stop();
	});
});

describe("FileTailer: lines", () => {
	test("holds back a partial last line until its newline arrives", async () => {
		await writeFile(path, "");
		const { tailer, lines } = setup();
		await tailer.poll();

		await appendFile(path, "complete\npart");
		await tailer.poll();
		expect(lines).toEqual(["complete"]);

		await appendFile(path, "ial\n");
		await tailer.poll();
		expect(lines).toEqual(["complete", "partial"]);
		await tailer.stop();
	});

	test("handles CRLF and skips blank lines", async () => {
		await writeFile(path, "");
		const { tailer, lines } = setup();
		await tailer.poll();

		await appendFile(path, "a\r\n\nb\r\n\r\nc\n");
		await tailer.poll();

		expect(lines).toEqual(["a", "b", "c"]);
		await tailer.stop();
	});

	test("does not corrupt multibyte characters split across read chunks", async () => {
		await writeFile(path, "");
		const { tailer, lines } = setup({ chunkSize: 5 });
		await tailer.poll();

		await appendFile(path, "привет мир\n日本語のログ\n");
		await tailer.poll();

		expect(lines).toEqual(["привет мир", "日本語のログ"]);
		await tailer.stop();
	});

	test("delivers in batches of at most maxBatchLines, in order", async () => {
		await writeFile(path, "");
		const { tailer, lines, batches } = setup({ maxBatchLines: 3 });
		await tailer.poll();

		const input = Array.from({ length: 10 }, (_, i) => `line-${i}`);
		await appendFile(path, `${input.join("\n")}\n`);
		await tailer.poll();

		expect(lines).toEqual(input);
		expect(batches.map((b) => b.length)).toEqual([3, 3, 3, 1]);
		await tailer.stop();
	});

	test("reports each line's byte offset", async () => {
		await writeFile(path, "");
		const { tailer, batches } = setup();
		await tailer.poll();

		await appendFile(path, "ab\ncde\nf\n");
		await tailer.poll();

		expect(batches.flat().map((l) => l.offset)).toEqual([0, 3, 7]);
		await tailer.stop();
	});
});

describe("FileTailer: durability", () => {
	test("resumes after a restart without losing or repeating lines", async () => {
		await writeFile(path, "");
		const state = { current: null as TailState | null };

		const first = setup({}, state);
		await first.tailer.poll();
		await appendFile(path, "a\nb\n");
		await first.tailer.poll();
		await first.tailer.stop();
		expect(first.lines).toEqual(["a", "b"]);

		// The backend is down while Squid keeps writing
		await appendFile(path, "c\nd\n");

		const second = setup({}, state);
		await second.tailer.poll();
		expect(second.lines).toEqual(["c", "d"]);

		await appendFile(path, "e\n");
		await second.tailer.poll();
		expect(second.lines).toEqual(["c", "d", "e"]);
		await second.tailer.stop();
	});

	test("a failing consumer is retried and nothing is skipped or duplicated", async () => {
		await writeFile(path, "");
		let failures = 1;
		const delivered: string[] = [];
		const { tailer, errors } = setup({
			maxBatchLines: 2,
			onLines: async (batch) => {
				// Fail the second batch once (Redis down)
				if (batch[0]?.text === "l2" && failures-- > 0)
					throw new Error("redis down");
				delivered.push(...batch.map((l) => l.text));
			},
		});
		await tailer.poll();

		await appendFile(path, "l0\nl1\nl2\nl3\nl4\n");
		await tailer.poll();
		expect(delivered).toEqual(["l0", "l1"]);
		expect(errors).toHaveLength(1);

		await tailer.poll();
		expect(delivered).toEqual(["l0", "l1", "l2", "l3", "l4"]);
		await tailer.stop();
	});

	test("persists the position after every delivered batch", async () => {
		await writeFile(path, "");
		const state = { current: null as TailState | null };
		const { tailer } = setup({}, state);
		await tailer.poll();

		await appendFile(path, "abc\nde\n");
		await tailer.poll();

		expect(state.current?.offset).toBe(7);
		await tailer.stop();
	});
});

describe("FileTailer: rotation and truncation", () => {
	test("finishes the old file, then follows the new one", async () => {
		await writeFile(path, "");
		const { tailer, lines } = setup();
		await tailer.poll();

		await appendFile(path, "old-1\n");
		await tailer.poll();

		// Squid writes one more line, then rotates: access.log -> access.log.0, new access.log
		await appendFile(path, "old-2\n");
		await rename(path, `${path}.0`);
		await writeFile(path, "new-1\nnew-2\n");
		await tailer.poll();

		await appendFile(path, "new-3\n");
		await tailer.poll();

		expect(lines).toEqual(["old-1", "old-2", "new-1", "new-2", "new-3"]);
		await tailer.stop();
	});

	test("survives a gap while the new file does not exist yet", async () => {
		await writeFile(path, "");
		const { tailer, lines } = setup();
		await tailer.poll();

		await appendFile(path, "a\n");
		await rename(path, `${path}.0`);
		await tailer.poll(); // path is missing: keep draining the old file
		expect(lines).toEqual(["a"]);

		await writeFile(path, "b\n");
		await tailer.poll();
		expect(lines).toEqual(["a", "b"]);
		await tailer.stop();
	});

	test("a file rotated while the backend was down is read from its start", async () => {
		await writeFile(path, "x\n");
		const state = { current: null as TailState | null };
		const first = setup({ fromStart: true }, state);
		await first.tailer.poll();
		await first.tailer.stop();

		await rename(path, `${path}.0`);
		await writeFile(path, "after-rotation-1\nafter-rotation-2\n");

		const second = setup({}, state);
		await second.tailer.poll();

		expect(second.lines).toEqual(["after-rotation-1", "after-rotation-2"]);
		await second.tailer.stop();
	});

	test("restarts from the top when the file is truncated in place", async () => {
		await writeFile(path, "");
		const { tailer, lines } = setup();
		await tailer.poll();

		await appendFile(path, "one\ntwo\n");
		await tailer.poll();

		await truncate(path, 0);
		await appendFile(path, "three\n");
		await tailer.poll();

		expect(lines).toEqual(["one", "two", "three"]);
		await tailer.stop();
	});
});
