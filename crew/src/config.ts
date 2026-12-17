import { URL } from "url";

export interface CrewConfig {
  tirionSettingsPath: string;
  tirionTimeoutS: number;
  sonarHostUrl: string;
  sonarToken?: string;
  sonarProjectKey?: string;
  githubToken?: string;
  githubRepository?: string;
  crewMaxQueue: number;
  crewMaxTries: number;
  crewReruns: number;
  crewCostCapUsd: number;
  crewTestGlob: string;
  crewSchedule: string;
  crewStopAfterMinutes?: number;
  requiredChecks: string[];
  crewScoutMaxFiles: number;
  crewScoutMaxRetries: number;
}

/**
 * Loads and validates crew settings from environment variables or a provided dictionary.
 * Throws a descriptive error if validation fails.
 * Secrets are never printed in error messages or logs.
 */
export function loadCrewConfig(
  env: Record<string, string | undefined> = process.env
): CrewConfig {
  const tirionSettingsPath =
    env.TIRION_SETTINGS_PATH?.trim() || "./crew/tirion-settings.toml";
  if (!tirionSettingsPath) {
    throw new Error("Invalid configuration: TIRION_SETTINGS_PATH cannot be empty");
  }

  const rawTimeout = env.TIRION_TIMEOUT_S?.trim() || "900";
  const tirionTimeoutS = Number.parseInt(rawTimeout, 10);
  if (Number.isNaN(tirionTimeoutS) || tirionTimeoutS <= 0) {
    throw new Error(
      `Invalid configuration: TIRION_TIMEOUT_S must be a positive integer, got "${rawTimeout}"`
    );
  }

  const sonarHostUrl = env.SONAR_HOST_URL?.trim() || "https://sonarcloud.io";
  try {
    new URL(sonarHostUrl);
  } catch {
    throw new Error(
      `Invalid configuration: SONAR_HOST_URL must be a valid URL, got "${sonarHostUrl}"`
    );
  }

  const rawMaxQueue = env.CREW_MAX_QUEUE?.trim() || "80";
  const crewMaxQueue = Number.parseInt(rawMaxQueue, 10);
  if (Number.isNaN(crewMaxQueue) || crewMaxQueue <= 0) {
    throw new Error(
      `Invalid configuration: CREW_MAX_QUEUE must be a positive integer, got "${rawMaxQueue}"`
    );
  }

  const rawMaxTries = env.CREW_MAX_TRIES?.trim() || "2";
  const crewMaxTries = Number.parseInt(rawMaxTries, 10);
  if (Number.isNaN(crewMaxTries) || crewMaxTries <= 0) {
    throw new Error(
      `Invalid configuration: CREW_MAX_TRIES must be a positive integer, got "${rawMaxTries}"`
    );
  }

  const rawReruns = env.CREW_RERUNS?.trim() || "5";
  const crewReruns = Number.parseInt(rawReruns, 10);
  if (Number.isNaN(crewReruns) || crewReruns <= 0) {
    throw new Error(
      `Invalid configuration: CREW_RERUNS must be a positive integer, got "${rawReruns}"`
    );
  }

  const rawCostCap = env.CREW_COST_CAP_USD?.trim() || "30";
  const crewCostCapUsd = Number.parseFloat(rawCostCap);
  if (Number.isNaN(crewCostCapUsd) || crewCostCapUsd <= 0) {
    throw new Error(
      `Invalid configuration: CREW_COST_CAP_USD must be a positive number, got "${rawCostCap}"`
    );
  }

  const crewTestGlob = env.CREW_TEST_GLOB?.trim() || "test/**/*.test.ts";
  if (!crewTestGlob) {
    throw new Error("Invalid configuration: CREW_TEST_GLOB cannot be empty");
  }

  const crewSchedule = env.CREW_SCHEDULE?.trim() || "0 23 * * *";
  if (!crewSchedule) {
    throw new Error("Invalid configuration: CREW_SCHEDULE cannot be empty");
  }

  const rawStopAfter = env.CREW_STOP_AFTER_MINUTES?.trim();
  let crewStopAfterMinutes: number | undefined;
  if (rawStopAfter) {
    const parsed = Number.parseInt(rawStopAfter, 10);
    if (Number.isNaN(parsed) || parsed <= 0) {
      throw new Error(
        `Invalid configuration: CREW_STOP_AFTER_MINUTES must be a positive integer, got "${rawStopAfter}"`
      );
    }
    crewStopAfterMinutes = parsed;
  }

  const sonarToken = env.SONAR_TOKEN?.trim() || undefined;
  const sonarProjectKey = env.SONAR_PROJECT_KEY?.trim() || undefined;
  const githubToken = env.GITHUB_TOKEN?.trim() || undefined;
  const githubRepository = env.GITHUB_REPOSITORY?.trim() || undefined;

  const rawRequired = env.CREW_REQUIRED_CHECKS?.trim();
  const requiredChecks = rawRequired
    ? rawRequired.split(",").map((s) => s.trim()).filter(Boolean)
    : ["Build and Test", "SonarCloud Code Analysis"];

  const rawScoutMaxFiles = env.CREW_SCOUT_MAX_FILES?.trim() || "5";
  const crewScoutMaxFiles = Number.parseInt(rawScoutMaxFiles, 10);
  if (Number.isNaN(crewScoutMaxFiles) || crewScoutMaxFiles <= 0) {
    throw new Error(
      `Invalid configuration: CREW_SCOUT_MAX_FILES must be a positive integer, got "${rawScoutMaxFiles}"`
    );
  }

  const rawScoutMaxRetries = env.CREW_SCOUT_MAX_RETRIES?.trim() || "1";
  const crewScoutMaxRetries = Number.parseInt(rawScoutMaxRetries, 10);
  if (Number.isNaN(crewScoutMaxRetries) || crewScoutMaxRetries < 0) {
    throw new Error(
      `Invalid configuration: CREW_SCOUT_MAX_RETRIES must be a non-negative integer, got "${rawScoutMaxRetries}"`
    );
  }

  return {
    tirionSettingsPath,
    tirionTimeoutS,
    sonarHostUrl,
    sonarToken,
    sonarProjectKey,
    githubToken,
    githubRepository,
    crewMaxQueue,
    crewMaxTries,
    crewReruns,
    crewCostCapUsd,
    crewTestGlob,
    crewSchedule,
    crewStopAfterMinutes,
    requiredChecks,
    crewScoutMaxFiles,
    crewScoutMaxRetries,
  };
}

/**
 * Returns a copy of the config safe for logging:
 * every field whose name contains "token", "key" or "secret" (case-insensitive)
 * becomes "[redacted]" when it is set.
 */
export function redactConfig<T extends Record<string, any>>(config: T): T {
  const safe: Record<string, any> = { ...config };
  for (const key of Object.keys(safe)) {
    const lowerKey = key.toLowerCase();
    if (
      lowerKey.includes("token") ||
      lowerKey.includes("key") ||
      lowerKey.includes("secret")
    ) {
      if (safe[key] !== undefined && safe[key] !== null && safe[key] !== "") {
        safe[key] = "[redacted]";
      }
    }
  }
  return safe as T;
}
