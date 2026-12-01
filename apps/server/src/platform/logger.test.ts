import { describe, expect, test } from "bun:test";
import { createLogger } from "./logger";

describe("createLogger", () => {
  test("writes one JSON line per entry, with its fields", () => {
    const lines: string[] = [];
    createLogger("info", (line) => lines.push(line)).info("started", { port: 8080 });
    expect(JSON.parse(lines[0] ?? "")).toMatchObject({ level: "info", message: "started", port: 8080 });
  });

  test("drops entries below the configured level", () => {
    const lines: string[] = [];
    const logger = createLogger("warn", (line) => lines.push(line));
    logger.debug("noise");
    logger.info("noise");
    logger.warn("kept");
    logger.error("kept");
    expect(lines).toHaveLength(2);
  });
});
