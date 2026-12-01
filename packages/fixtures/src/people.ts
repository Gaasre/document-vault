/**
 * Placeholder names, the kind every country uses on sample forms. Generated
 * documents use only these: never add a real person's name.
 */
export const fakePeople = {
  de: { givenName: "Max", familyName: "Mustermann" },
  fr: { givenName: "Jean", familyName: "Dupont" },
  en: { givenName: "John", familyName: "Doe" },
  ar: { givenName: "فلان", familyName: "الفلاني" },
} as const;

export type FixtureLanguage = keyof typeof fakePeople;

export const fixtureLanguages = Object.keys(fakePeople) as FixtureLanguage[];

export function fakeFullName(language: FixtureLanguage): string {
  const { givenName, familyName } = fakePeople[language];
  return `${givenName} ${familyName}`;
}
