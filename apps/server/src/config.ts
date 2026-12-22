import { type Static, Type as t } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import Ajv from "ajv";

const ajv = new Ajv();

export const configSchema = t.Intersect([
	t.Object({
		NODE_ENV: t.Union(
			[t.Literal("development"), t.Literal("production"), t.Literal("test")],
			{
				default: "development",
			},
		),
		SQUID_LISTENERS: t.String({
			default: "0.0.0.0:5140",
			description:
				"Used for listen udp logs. Example: 0.0.0.0:5140,0.0.0.0:5141,...",
		}),
		LOG_SOURCE: t.Union([t.Literal("udp"), t.Literal("file")], {
			default: "udp",
			description:
				"udp: Squid sends access_log over UDP (fast, lines are lost if the backend is down). file: tail the access log file (durable, resumes after a restart).",
		}),
		LOG_FILE: t.String({
			default: "/var/log/squid/access.log",
			description: "Squid access log to follow when LOG_SOURCE=file.",
		}),
		LOG_FROM_START: t.Boolean({
			default: false,
			description:
				"LOG_SOURCE=file: on the very first start read the existing file from its beginning instead of its end.",
		}),
		LOG_POLL_MS: t.Number({
			default: 500,
			description: "LOG_SOURCE=file: how often the file is checked.",
		}),
	}),
	t.Partial(
		t.Object({
			CLUSTER_MODE: t.Boolean({ default: false }),
			SENTRY_ENABLED: t.Boolean({ default: true }),
			LOG_FORMAT: t.String(),
			REDIS_HOST: t.String({ default: "localhost" }),
			REDIS_PORT: t.String({ default: "6379" }),
			BACKEND_PORT: t.String({ default: "3000" }),
			REDIS_PASSWORD: t.String(),
			REDIS_TLS_CA: t.String({ default: "/tls/ca.crt" }),
			REDIS_TLS_CERT: t.String({ default: "/tls/client.crt" }),
			REDIS_TLS_KEY: t.String({ default: "/tls/client.key" }),
		}),
	),
]);

export type TConfig = Static<typeof configSchema>;
const validate = ajv.compile(configSchema);

export const checkConfig = () => {
	// Defaults first, otherwise every required field that has a default is reported as missing
	const withDefaults = Value.Default(configSchema, { ...Bun.env });
	const data = Value.Convert(configSchema, withDefaults);

	if (!validate(data)) {
		console.error("Validation errors:", validate.errors);
	}

	return Value.Parse(configSchema, data);
};

export const config = checkConfig();
