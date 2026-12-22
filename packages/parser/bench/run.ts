/**
 * Parser benchmark.
 *
 *   bun run benchmark                      # measure the current parser
 *   bun run benchmark --lines=200000 --runs=20
 *   bun run benchmark --compare=/path/to/other/parser.ts
 *
 * --compare loads a second parser module (anything exporting `parse`), runs both
 * interleaved so machine noise hits them equally, and checks that the output is
 * identical before reporting the speedup. Typical use: copy the current
 * parser.ts to /tmp/before.ts, change the code, then compare against the copy.
 */
import { parseArgs } from "node:util";
import { generateLines } from "./generate";

type ParseFn = (lines: string[]) => unknown[];

const { values } = parseArgs({
	args: Bun.argv.slice(2),
	options: {
		lines: { type: "string", default: "100000" },
		runs: { type: "string", default: "15" },
		warmup: { type: "string", default: "3" },
		compare: { type: "string" },
	},
	strict: true,
});

const LINES = Number(values.lines);
const RUNS = Number(values.runs);
const WARMUP = Number(values.warmup);

interface Stats {
	median: number;
	min: number;
	p95: number;
	linesPerSecond: number;
}

function summarize(samples: number[]): Stats {
	const sorted = [...samples].sort((a, b) => a - b);
	const median = sorted[Math.floor(sorted.length / 2)] as number;

	return {
		median,
		min: sorted[0] as number,
		p95: sorted[
			Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
		] as number,
		linesPerSecond: LINES / (median / 1000),
	};
}

const format = (name: string, stats: Stats) =>
	`${name.padEnd(10)} median ${stats.median.toFixed(1).padStart(7)} ms | min ${stats.min.toFixed(1).padStart(7)} | p95 ${stats.p95.toFixed(1).padStart(7)} | ${Math.round(stats.linesPerSecond / 1000)}k lines/s`;

async function load(path: string): Promise<ParseFn> {
	const module = await import(Bun.pathToFileURL(path).href);
	return (lines) => module.parse(lines);
}

const current = await load(
	new URL("../src/parser.ts", import.meta.url).pathname,
);
const other = values.compare ? await load(values.compare) : null;
const lines = generateLines(LINES);

const samples = { current: [] as number[], other: [] as number[] };
let currentOutput: unknown[] = [];
let otherOutput: unknown[] = [];

console.log(`${LINES} lines, ${WARMUP} warmup + ${RUNS} measured runs\n`);

for (let run = 0; run < WARMUP + RUNS; run += 1) {
	const measured = run >= WARMUP;

	for (const [name, parse] of [
		["current", current],
		...(other ? ([["other", other]] as const) : []),
	] as const) {
		const start = performance.now();
		const output = parse(lines);
		const elapsed = performance.now() - start;

		if (measured) samples[name].push(elapsed);
		if (name === "current") currentOutput = output;
		else otherOutput = output;
	}
}

const currentStats = summarize(samples.current);
console.log(format("current", currentStats));

if (other) {
	const otherStats = summarize(samples.other);
	console.log(format("compare", otherStats));

	const identical =
		JSON.stringify(currentOutput) === JSON.stringify(otherOutput);
	console.log(
		`\nspeedup (compare / current): ${(otherStats.median / currentStats.median).toFixed(2)}x`,
	);
	console.log(
		`output identical: ${identical ? "yes" : "NO - results differ!"}`,
	);
	if (!identical) process.exitCode = 1;
}
