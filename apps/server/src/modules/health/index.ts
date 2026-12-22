import { Elysia, t } from "elysia";

export const Health = new Elysia()
	.get(
		"/ping",
		{
			detail: {
				description: "Use for ping",
			},
			response: {
				"200": t.Literal("pong"),
			},
		},
		() => "pong",
	)
	.get(
		"/health",
		{
			detail: {
				description: "Health check endpoint",
			},
			response: t.Object({
				status: t.Literal("ok"),
				timestamp: t.String(),
			}),
		},
		() => {
			return { status: "ok", timestamp: new Date().toISOString() };
		},
	);
