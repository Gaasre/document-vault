import { describe, expect, test } from "bun:test";
import { fakeFullName, fixtureLanguages } from "./people";

describe("fake people", () => {
  test("cover the four document languages the vault reads", () => {
    expect(fixtureLanguages.toSorted()).toEqual(["ar", "de", "en", "fr"]);
  });

  test("join given and family names", () => {
    expect(fakeFullName("de")).toBe("Max Mustermann");
    expect(fakeFullName("ar")).toBe("فلان الفلاني");
  });
});
