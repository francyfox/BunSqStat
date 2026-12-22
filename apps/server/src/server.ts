import cluster from "node:cluster";
import { cors } from "@elysia/cors";
import { openapi } from "@elysia/openapi";
import * as Sentry from "@sentry/bun";
import { Elysia, NotFound, ValidationError } from "elysia";
import { rateLimit } from "elysia-rate-limit";
import { config } from "@/config";
import { InvalidSearchError } from "@/libs/errors";
import { loggerPlugin } from "@/libs/logger";
import { redisClient, redisSubscriber } from "@/libs/redis";
import { routes } from "@/routes";
import { startupMessage } from "@/utils/startup";

const signals = ["SIGINT", "SIGTERM"];

for (const signal of signals) {
	process.on(signal, async () => {
		console.log(`Received ${signal}. Initiating graceful shutdown...`);
		redisClient.close();
		redisSubscriber.close();
		await app.stop();

		process.exit(0);
	});
}

process.on("uncaughtException", (error) => {
	console.error(error);
	Sentry.captureException(error);
});

process.on("unhandledRejection", (error) => {
	console.error(error);
	Sentry.captureException(error);
});

const app = new Elysia()
	// Declared before the routes: a hook only covers routes registered after it
	.onError({ as: "global" }, ({ error, set }) => {
		if (error instanceof NotFound) {
			set.status = 404;
			return { error: "Not found" };
		}

		if (error instanceof InvalidSearchError) {
			set.status = 400;
			return { error: "Invalid search", message: error.message };
		}

		// Wrong input from a client is not a bug in the server: don't send it to Sentry
		if (error instanceof ValidationError) return undefined;

		console.log(error);
		Sentry.captureException(error);
		return undefined; // keep the default response
	})
	// @ts-expect-error
	.use([loggerPlugin, routes, cors(), openapi(), rateLimit()])
	.onRequest(({ request, path }) => {
		Sentry.startSpan(
			{
				op: "http.server",
				name: `${request.method} ${path}`,
			},
			() => {
				// span will be automatically ended
			},
		);
	});

app.listen(
	{
		port: config.BACKEND_PORT!,
	},
	() => {
		if (cluster.isPrimary) {
			startupMessage(app);
		}
	},
);
