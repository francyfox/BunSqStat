import { Elysia, t } from "elysia";
import { websocket } from "elysia/websocket";
import { nanoid } from "nanoid";
import { config } from "@/config";
import { STALE_TIMEOUT } from "@/consts";
import { AccessLogSchema } from "@/modules/access-logs/types";
import { type WebSocketClient, WsService } from "@/modules/ws/ws.service";

const LogModel = t.Object({
	changedLinesCount: t.Number(),
	data: t.Object({
		items: t.Array(AccessLogSchema),
		count: t.Number(),
		total: t.Number(),
	}),
});

setInterval(
	() => WsService.cleanupDeadConnections(STALE_TIMEOUT),
	STALE_TIMEOUT,
);

const sockets = new Map<string, { clientId: string; channel: string }>();

const wsConfig = {
	body: t.Any(),
	open(ws: any) {
		const { log } = ws.params as { log: string };

		const clientId = nanoid(10);
		const client: WebSocketClient = {
			id: clientId,
			ws,
			lastPing: Date.now(),
			channel: log,
		};

		sockets.set(ws.id, { clientId, channel: log });

		WsService.connectedClients.set(clientId, client);
		ws.subscribe(log);
		ws.send(
			JSON.stringify({
				type: "hello",
				clientId,
				totalClients: WsService.connectedClients.size,
			}),
		);

		if (config.NODE_ENV !== "production") {
			console.info(
				`WebSocket client [${clientId}] connected to ${log} channel. Total clients: ${WsService.connectedClients.size}`,
			);
		}
	},
	message(ws: any, message: any) {
		const clientId = sockets.get(ws.id)?.clientId;
		const client = clientId && WsService.connectedClients.get(clientId);

		if (client) {
			client.lastPing = Date.now();

			if (typeof message === "object") {
				switch ((message as any)?.type) {
					case "ping":
						ws.send(JSON.stringify({ type: "pong" }));
						break;
					default:
						ws.send(JSON.stringify({ type: "error", message: "NO_CONTENT" }));
				}
			}
		}
	},
	close(ws: any) {
		const { clientId, channel = "access-logs" } = sockets.get(ws.id) ?? {};
		sockets.delete(ws.id);
		ws.unsubscribe(channel);
		if (clientId && WsService.connectedClients.has(clientId)) {
			WsService.connectedClients.delete(clientId);
			console.info(
				`WebSocket client [${clientId}] disconnected. Total clients: ${WsService.connectedClients.size}`,
			);
		}
	},
};

export const WS = new Elysia()
	.use(websocket())
	.model({
		"log.response": LogModel,
	})
	.ws("/ws/:log", wsConfig)
	.ws("/api/ws/:log", wsConfig);
