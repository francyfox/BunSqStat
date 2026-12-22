import { type FileHandle, open, stat } from "node:fs/promises";

/** Where the tailer stopped: enough to resume after a restart without loss or repeats. */
export interface TailState {
	inode: number;
	/** Byte offset of the first line that has NOT been delivered yet. */
	offset: number;
}

export interface TailLine {
	text: string;
	/** Byte offset of the line start within its file; unique per (inode, offset). */
	offset: number;
}

export interface TailOptions {
	path: string;
	/** Start of an unseen file: read it whole, or only what is appended from now on. */
	fromStart?: boolean;
	pollMs?: number;
	maxBatchLines?: number;
	chunkSize?: number;
	loadState: () => Promise<TailState | null>;
	saveState: (state: TailState) => Promise<void>;
	/**
	 * Receives complete lines in order. If it throws, the batch is retried on the
	 * next poll and nothing after it is delivered, so the tailer never skips lines.
	 */
	onLines: (lines: TailLine[], inode: number) => Promise<void>;
	onError?: (error: unknown) => void;
}

const NEWLINE = 10;
/** A "line" longer than this is garbage (binary data, missing newline): drop it instead of growing forever. */
const MAX_LINE_BYTES = 1024 * 1024;

/**
 * Follows a log file the way `tail -F` does, but durable: the position is
 * persisted after every delivered batch, rotation (rename + new file) and
 * truncation are detected, and a half-written last line is held back until its
 * newline arrives.
 *
 * It polls with `stat` instead of relying on inotify, which is unreliable on
 * Docker bind mounts and network file systems.
 */
export class FileTailer {
	private readonly path: string;
	private readonly fromStart: boolean;
	private readonly pollMs: number;
	private readonly maxBatchLines: number;
	private readonly chunkSize: number;
	private readonly options: TailOptions;

	private handle: FileHandle | null = null;
	private inode = 0;
	/** Next byte to read from the file. */
	private position = 0;
	/** Offset after the last delivered line; what is persisted. */
	private committed = 0;
	/** Bytes read after `committed` that do not yet end in a newline. */
	private carry: Buffer = Buffer.alloc(0);
	/** A file that did not exist when we started is new, so read it from the first byte. */
	private sawMissingFile = false;

	private timer: ReturnType<typeof setTimeout> | null = null;
	private running = false;
	private inFlight: Promise<void> = Promise.resolve();

	constructor(options: TailOptions) {
		this.options = options;
		this.path = options.path;
		this.fromStart = options.fromStart ?? false;
		this.pollMs = options.pollMs ?? 500;
		this.maxBatchLines = options.maxBatchLines ?? 1000;
		this.chunkSize = options.chunkSize ?? 1024 * 1024;
	}

	start() {
		if (this.running) return;
		this.running = true;
		this.schedule(0);
	}

	async stop() {
		this.running = false;
		if (this.timer) clearTimeout(this.timer);
		await this.inFlight;
		await this.closeHandle();
	}

	/** One polling step: drain what is available, follow rotation. Exposed for tests. */
	async poll() {
		try {
			if (!this.handle && !(await this.openFile())) return;

			const rotated = await this.isRotated();
			await this.drain();

			if (rotated) {
				await this.closeHandle();
				if (await this.openFile(true)) await this.drain();
			}
		} catch (error) {
			this.options.onError?.(error);
			this.rewind();
		}
	}

	private schedule(delay: number) {
		this.timer = setTimeout(() => {
			this.inFlight = this.poll().finally(() => {
				if (this.running) this.schedule(this.pollMs);
			});
		}, delay);
	}

	/**
	 * Opens the file and decides where to start:
	 * - saved position for the same file: resume (also catches up on what was written while we were down)
	 * - saved position but a different file: it was rotated while we were down, read the new one from its start
	 * - nothing saved: the end of the file (or the start with `fromStart`)
	 */
	private async openFile(afterRotation = false): Promise<boolean> {
		let handle: FileHandle;
		try {
			handle = await open(this.path, "r");
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") {
				this.sawMissingFile = true;
				return false;
			}
			throw error;
		}

		const info = await handle.stat();
		const saved = afterRotation ? null : await this.options.loadState();

		let offset: number;
		if (saved && saved.inode === info.ino) {
			offset = saved.offset <= info.size ? saved.offset : 0;
		} else if (
			saved ||
			afterRotation ||
			this.sawMissingFile ||
			this.fromStart
		) {
			offset = 0;
		} else {
			offset = info.size;
		}

		this.handle = handle;
		this.inode = info.ino;
		this.position = offset;
		this.committed = offset;
		this.carry = Buffer.alloc(0);
		this.sawMissingFile = false;

		await this.options.saveState({ inode: this.inode, offset });

		return true;
	}

	private async closeHandle() {
		const handle = this.handle;
		this.handle = null;
		await handle?.close();
	}

	/** True when the path now points at a different file than the one we hold open. */
	private async isRotated(): Promise<boolean> {
		try {
			const onDisk = await stat(this.path);
			return onDisk.ino !== this.inode;
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
			throw error;
		}
	}

	/** Reads to EOF, delivering complete lines in batches. */
	private async drain() {
		const handle = this.handle;
		if (!handle) return;

		const { size } = await handle.stat();
		if (size < this.position) {
			// Truncated in place (copytruncate): start over from the top
			this.position = 0;
			this.committed = 0;
			this.carry = Buffer.alloc(0);
			await this.options.saveState({ inode: this.inode, offset: 0 });
		}

		await this.readFrom(handle, Buffer.allocUnsafe(this.chunkSize));
	}

	/** Recursion per chunk (not per byte): ends at EOF. */
	private async readFrom(handle: FileHandle, buffer: Buffer): Promise<void> {
		const { bytesRead } = await handle.read(
			buffer,
			0,
			buffer.length,
			this.position,
		);
		if (bytesRead === 0) return;

		this.position += bytesRead;
		await this.deliver(
			Buffer.concat([this.carry, buffer.subarray(0, bytesRead)]),
		);

		return this.readFrom(handle, buffer);
	}

	/** Splits `data` (which starts at `committed`) into lines and delivers the complete ones. */
	private async deliver(data: Buffer) {
		const lastNewline = data.lastIndexOf(NEWLINE);

		if (lastNewline === -1) {
			this.carry =
				data.length > MAX_LINE_BYTES ? this.dropOversizedLine(data) : data;
			return;
		}

		const lines = this.splitLines(data.subarray(0, lastNewline + 1));
		this.carry = data.subarray(lastNewline + 1);

		await this.deliverBatches(lines, this.committed + lastNewline + 1);
	}

	private dropOversizedLine(data: Buffer): Buffer {
		this.options.onError?.(
			new Error(
				`Line longer than ${MAX_LINE_BYTES} bytes dropped at offset ${this.committed}`,
			),
		);
		this.committed += data.length;
		return Buffer.alloc(0);
	}

	private splitLines(complete: Buffer): TailLine[] {
		const lines: TailLine[] = [];
		let start = 0;

		for (
			let end = complete.indexOf(NEWLINE);
			end !== -1;
			end = complete.indexOf(NEWLINE, start)
		) {
			// Strip a trailing "\r" (CRLF)
			const textEnd = end > start && complete[end - 1] === 13 ? end - 1 : end;
			if (textEnd > start) {
				lines.push({
					text: complete.toString("utf8", start, textEnd),
					offset: this.committed + start,
				});
			}
			start = end + 1;
		}

		return lines;
	}

	/**
	 * Delivers in batches and persists the position after each one, so a failure
	 * only repeats the batch that failed.
	 */
	private async deliverBatches(
		lines: TailLine[],
		endOffset: number,
		from = 0,
	): Promise<void> {
		if (from >= lines.length) {
			// Only blank lines (or nothing) left: still advance past them
			await this.commit(endOffset);
			return;
		}

		const batch = lines.slice(from, from + this.maxBatchLines);
		const next = from + batch.length;

		await this.options.onLines(batch, this.inode);

		const nextOffset =
			next < lines.length ? (lines[next] as TailLine).offset : endOffset;
		await this.commit(nextOffset);

		return this.deliverBatches(lines, endOffset, next);
	}

	private async commit(offset: number) {
		this.committed = offset;
		await this.options.saveState({ inode: this.inode, offset });
	}

	/** After a failure, go back to the last delivered position and re-read from there. */
	private rewind() {
		this.position = this.committed;
		this.carry = Buffer.alloc(0);
	}
}
