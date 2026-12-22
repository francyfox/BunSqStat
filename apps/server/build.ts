import { rm } from "node:fs/promises";

(async () => {
	await rm("./dist", { recursive: true, force: true });
	// @ts-expect-error
	await Bun.build({
		target: "bun",
		root: "./src",
		format: "esm",
		entrypoints: ["./src/index.ts"],
		outdir: "./dist",
		splitting: true,
		sourcemap: "linked",
		minify: {
			whitespace: true,
			syntax: true,
		},
	});

	console.log("Build complete!");
})();
