import { describe, expect, test } from "bun:test";
import { EmailSchema, MIN_PASSWORD_LENGTH, NewAccountSchema, PasswordSchema } from "./accounts";

describe("EmailSchema", () => {
  test("trims and lowercases, as accounts are matched", () => {
    expect(EmailSchema.parse("  Max@Example.COM ")).toBe("max@example.com");
  });

  test("rejects text that is not an email address", () => {
    expect(EmailSchema.safeParse("max at example").success).toBe(false);
  });
});

describe("PasswordSchema", () => {
  test(`needs at least ${MIN_PASSWORD_LENGTH} characters`, () => {
    expect(PasswordSchema.safeParse("a".repeat(MIN_PASSWORD_LENGTH - 1)).success).toBe(false);
    expect(PasswordSchema.safeParse("a".repeat(MIN_PASSWORD_LENGTH)).success).toBe(true);
  });

  test("keeps spaces, so passphrases work", () => {
    expect(PasswordSchema.parse(" four words of text ")).toBe(" four words of text ");
  });
});

describe("NewAccountSchema", () => {
  test("rejects a blank name", () => {
    const result = NewAccountSchema.safeParse({
      name: "   ",
      email: "max@example.com",
      password: "a long enough passphrase",
    });
    expect(result.success).toBe(false);
  });
});
