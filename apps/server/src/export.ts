import { regexMap } from "./consts";
import type { TAnomalySettings } from "./modules/access-logs/metrics/anomaly-settings";
import type {
	TAnomaly,
	TInsightsResponse,
} from "./modules/access-logs/metrics/insights-types";
import type {
	TAccessLogMetricsResponse,
	TMetricDomainItem,
	TMetricDomainOptions,
} from "./modules/access-logs/metrics/types";
import type { getLogParams, TAccessLog } from "./modules/access-logs/types";

const accessKeys = Array.from(regexMap.keys());

export {
	accessKeys,
	type getLogParams,
	type TAccessLog,
	type TAccessLogMetricsResponse,
	type TAnomaly,
	type TAnomalySettings,
	type TInsightsResponse,
	type TMetricDomainItem,
	type TMetricDomainOptions,
};
