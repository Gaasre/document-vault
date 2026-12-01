import { describe, expect, test } from "bun:test";
import { MAX_TAGS_PER_DOCUMENT, NewDocumentSchema, TagSchema, TagsSchema } from "./documents";

const valid = { title: "Rental contract", personId: "person-1", typeId: "type-1", fileIds: ["file-1"] };

describe("TagSchema", () => {
  test("trims and joins runs of spaces", () => {
    expect(TagSchema.parse("  car   purchase ")).toBe("car purchase");
  });

  test("rejects a tag of only spaces", () => {
    expect(TagSchema.safeParse("   ").success).toBe(false);
  });
});

describe("TagsSchema", () => {
  test("keeps each tag once, ignoring case, in the order given", () => {
    expect(TagsSchema.parse(["Tax 2025", "car", "tax 2025", "Ärzte", "ärzte"])).toEqual([
      "Tax 2025",
      "car",
      "Ärzte",
    ]);
  });

  test(`allows at most ${MAX_TAGS_PER_DOCUMENT} tags`, () => {
    const many = Array.from({ length: MAX_TAGS_PER_DOCUMENT + 1 }, (_, i) => `tag ${i}`);
    expect(TagsSchema.safeParse(many).success).toBe(false);
  });
});

describe("NewDocumentSchema", () => {
  test("needs only a title, a person, a type and one file; date and tags are optional", () => {
    expect(NewDocumentSchema.parse(valid)).toEqual({ ...valid, date: null, tags: [] });
  });

  test("needs at least one file", () => {
    expect(NewDocumentSchema.safeParse({ ...valid, fileIds: [] }).success).toBe(false);
  });

  test("takes each file once", () => {
    expect(NewDocumentSchema.safeParse({ ...valid, fileIds: ["file-1", "file-1"] }).success).toBe(false);
  });

  test("takes a calendar date, not a time", () => {
    expect(NewDocumentSchema.parse({ ...valid, date: "2025-03-14" }).date).toBe("2025-03-14");
    expect(NewDocumentSchema.safeParse({ ...valid, date: "2025-03-14T10:00:00Z" }).success).toBe(false);
    expect(NewDocumentSchema.safeParse({ ...valid, date: "2025-02-30" }).success).toBe(false);
  });

  test("rejects a blank title", () => {
    expect(NewDocumentSchema.safeParse({ ...valid, title: "  " }).success).toBe(false);
  });
});
