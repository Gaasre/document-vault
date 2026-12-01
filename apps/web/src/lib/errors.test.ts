import { ORPCError } from "@orpc/client";
import { describe, expect, test } from "vitest";
import { errorMessage } from "./errors";

describe("errorMessage", () => {
  test("passes on the message of an error the contract defines", () => {
    const error = new ORPCError("CONFLICT", {
      defined: true,
      message: "An account with this email already exists.",
    });
    expect(errorMessage(error)).toBe("An account with this email already exists.");
  });

  test("explains an address the vault does not answer on", () => {
    const error = new ORPCError("MISDIRECTED_REQUEST", { status: 421 });
    expect(errorMessage(error)).toContain("does not answer on this address");
  });

  test("tells a network failure apart from a server failure", () => {
    expect(errorMessage(new TypeError("Failed to fetch"))).toContain("Could not reach the vault");
    expect(errorMessage(new ORPCError("INTERNAL_SERVER_ERROR"))).toContain(
      "Something went wrong on the vault",
    );
  });
});
