import { describe, it } from "node:test";
import * as assert from "assert";
import { loadCrewConfig, redactConfig } from "../src/config.js";

describe("config", () => {
  it("loads default configuration when env is empty", () => {
    const config = loadCrewConfig({});
    assert.strictEqual(config.tirionSettingsPath, "./crew/tirion-settings.toml");
    assert.strictEqual(config.tirionTimeoutS, 900);
    assert.strictEqual(config.sonarHostUrl, "https://sonarcloud.io");
    assert.strictEqual(config.crewMaxQueue, 80);
    assert.strictEqual(config.crewMaxTries, 2);
    assert.strictEqual(config.crewReruns, 5);
    assert.strictEqual(config.crewCostCapUsd, 30);
    assert.strictEqual(config.crewTestGlob, "test/**/*.test.ts");
    assert.strictEqual(config.crewSchedule, "0 23 * * *");
    assert.strictEqual(config.sonarToken, undefined);
    assert.strictEqual(config.sonarProjectKey, undefined);
    assert.strictEqual(config.githubToken, undefined);
    assert.strictEqual(config.crewStopAfterMinutes, undefined);
  });

  it("loads valid custom env variables", () => {
    const env = {
      TIRION_SETTINGS_PATH: "./custom/settings.toml",
      TIRION_TIMEOUT_S: "1200",
      SONAR_HOST_URL: "https://sonar.example.com",
      SONAR_TOKEN: "secret_sonar_token",
      SONAR_PROJECT_KEY: "my_project",
      GITHUB_TOKEN: "secret_gh_token",
      CREW_MAX_QUEUE: "50",
      CREW_MAX_TRIES: "3",
      CREW_RERUNS: "10",
      CREW_COST_CAP_USD: "50.5",
      CREW_TEST_GLOB: "tests/**/*.ts",
      CREW_SCHEDULE: "0 0 * * *",
      CREW_STOP_AFTER_MINUTES: "320",
    };
    const config = loadCrewConfig(env);
    assert.strictEqual(config.tirionSettingsPath, "./custom/settings.toml");
    assert.strictEqual(config.tirionTimeoutS, 1200);
    assert.strictEqual(config.sonarHostUrl, "https://sonar.example.com");
    assert.strictEqual(config.sonarToken, "secret_sonar_token");
    assert.strictEqual(config.sonarProjectKey, "my_project");
    assert.strictEqual(config.githubToken, "secret_gh_token");
    assert.strictEqual(config.crewMaxQueue, 50);
    assert.strictEqual(config.crewMaxTries, 3);
    assert.strictEqual(config.crewReruns, 10);
    assert.strictEqual(config.crewCostCapUsd, 50.5);
    assert.strictEqual(config.crewTestGlob, "tests/**/*.ts");
    assert.strictEqual(config.crewSchedule, "0 0 * * *");
    assert.strictEqual(config.crewStopAfterMinutes, 320);
  });

  it("fails with clear error on invalid TIRION_TIMEOUT_S", () => {
    assert.throws(
      () => loadCrewConfig({ TIRION_TIMEOUT_S: "invalid" }),
      (err: Error) => {
        assert.ok(err.message.includes("TIRION_TIMEOUT_S must be a positive integer"));
        return true;
      }
    );
  });

  it("fails with clear error on invalid SONAR_HOST_URL", () => {
    assert.throws(
      () => loadCrewConfig({ SONAR_HOST_URL: "not-a-url" }),
      (err: Error) => {
        assert.ok(err.message.includes("SONAR_HOST_URL must be a valid URL"));
        return true;
      }
    );
  });

  it("fails with clear error on invalid CREW_MAX_QUEUE", () => {
    assert.throws(
      () => loadCrewConfig({ CREW_MAX_QUEUE: "-5" }),
      (err: Error) => {
        assert.ok(err.message.includes("CREW_MAX_QUEUE must be a positive integer"));
        return true;
      }
    );
  });

  it("fails with clear error on invalid CREW_STOP_AFTER_MINUTES", () => {
    assert.throws(
      () => loadCrewConfig({ CREW_STOP_AFTER_MINUTES: "invalid" }),
      (err: Error) => {
        assert.ok(err.message.includes("CREW_STOP_AFTER_MINUTES must be a positive integer"));
        return true;
      }
    );
    assert.throws(
      () => loadCrewConfig({ CREW_STOP_AFTER_MINUTES: "-10" }),
      (err: Error) => {
        assert.ok(err.message.includes("CREW_STOP_AFTER_MINUTES must be a positive integer"));
        return true;
      }
    );
  });

  it("never prints secrets in error messages", () => {
    const secretToken = "super_secret_token_12345";
    try {
      loadCrewConfig({
        SONAR_TOKEN: secretToken,
        TIRION_TIMEOUT_S: "invalid_number",
      });
      assert.fail("Should have thrown error");
    } catch (err) {
      const msg = (err as Error).message;
      assert.ok(!msg.includes(secretToken), "Error message should not contain secret token");
    }
  });

  it("redacts fields with token, key or secret in name when set", () => {
    const config = loadCrewConfig({
      GITHUB_TOKEN: "secret_gh_token",
      SONAR_TOKEN: "secret_sonar_token",
      SONAR_PROJECT_KEY: "my_project_key",
    });
    const safe = redactConfig(config);
    assert.strictEqual(safe.githubToken, "[redacted]");
    assert.strictEqual(safe.sonarToken, "[redacted]");
    assert.strictEqual(safe.sonarProjectKey, "[redacted]");
    assert.strictEqual(safe.tirionTimeoutS, 900);
    assert.strictEqual(safe.crewMaxQueue, 80);
  });
});
