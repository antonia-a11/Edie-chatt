import type { UKey } from "./i18n-ui";
import type { CurrentUser } from "./lib";

export type MaritalStatus = NonNullable<CurrentUser["maritalStatus"]>;
export type Education = NonNullable<CurrentUser["education"]>;

// The profile choices, in the order they are offered in the form:
// single, married, widowed first — exactly as the owner asked —
// then divorced and in a relationship.
export const MARITAL_OPTIONS: { value: MaritalStatus; key: UKey }[] = [
  { value: "single", key: "maritalSingle" },
  { value: "married", key: "maritalMarried" },
  { value: "widowed", key: "maritalWidowed" },
  { value: "divorced", key: "maritalDivorced" },
  { value: "partner", key: "maritalPartner" },
];

export const EDUCATION_OPTIONS: { value: Education; key: UKey }[] = [
  { value: "basic", key: "eduBasic" },
  { value: "secondary", key: "eduSecondary" },
  { value: "vocational", key: "eduVocational" },
  { value: "university", key: "eduUniversity" },
  { value: "other", key: "eduOther" },
];

export interface ProfileDetails {
  maritalStatus: MaritalStatus | null;
  education: Education | null;
  hasChildren: boolean | null;
  age: number | null;
  country: string | null;
}

/**
 * One readable line with a person's filled-in profile, e.g.
 * "Ženatý/vydatá · 45 rokov · Nemecko · Vysokoškolské · Má deti".
 * Empty when the person has not filled the profile in yet.
 */
export function profileSummary(
  tu: (key: UKey, vars?: Record<string, string | number>) => string,
  p: ProfileDetails,
): string {
  const parts: string[] = [];
  const marital = MARITAL_OPTIONS.find((o) => o.value === p.maritalStatus);
  if (marital) parts.push(tu(marital.key));
  if (p.age != null) parts.push(tu("ageYears", { age: p.age }));
  if (p.country) parts.push(p.country);
  const edu = EDUCATION_OPTIONS.find((o) => o.value === p.education);
  if (edu) parts.push(tu(edu.key));
  if (p.hasChildren != null) {
    parts.push(tu(p.hasChildren ? "childrenSummaryYes" : "childrenSummaryNo"));
  }
  return parts.join(" · ");
}
