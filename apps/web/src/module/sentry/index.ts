import * as Sentry from "@sentry/vue";
import type { App } from "vue";
import type { Router } from "vue-router";

export const sentryInit = (app: App<any>, router: Router) => {
	if (window.ENV?.SENTRY_ENABLED === "true") {
		Sentry.init({
			environment: "frontend",
			app,
			dsn: "https://d156531d5cf75eb9a43f196ae2177dba@o450533.ingest.us.sentry.io/4510335880265728",
			tunnel: "/api/sentry",
			dataCollection: { userInfo: true },
			integrations: [
				Sentry.consoleLoggingIntegration({ levels: ["warn", "error"] }),
				Sentry.globalHandlersIntegration(),
				Sentry.httpClientIntegration({
					// 4xx means the request was wrong (a bad filter, an expired page), which the UI shows to the user
					failedRequestStatusCodes: [[500, 599]],
				}),
				Sentry.browserApiErrorsIntegration({
					setTimeout: true,
					setInterval: true,
					requestAnimationFrame: true,
					XMLHttpRequest: true,
					eventTarget: true,
					unregisterOriginalCallbacks: true,
				}),
				Sentry.replayIntegration(),
				Sentry.browserTracingIntegration({
					router,
				}),
				Sentry.feedbackIntegration({
					colorScheme: "dark",
					showBranding: false,
				}),
			],
			// The browser could not reach the server (offline, VPN, server restarting): nothing to fix in the code
			ignoreErrors: [
				/NetworkError when attempting to fetch resource/,
				/Failed to fetch/,
				/Load failed/,
			],
			tracesSampleRate: 0.1,
			replaysSessionSampleRate: 0.1,
			replaysOnErrorSampleRate: 1.0,
			tracePropagationTargets: ["localhost", /^\/api\//],
		});
	}
};
