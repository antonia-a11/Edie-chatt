// Standalone actionFields() — returns the generated request-field attributes
// (name/type/required/min/max) for every action, read from the zod schemas
// in server/src/actions.ts. Replaces the SDK build-time macro.
import { GENERATED_FIELDS } from "./fields-generated";
export type ActionFields<A> = { readonly [K in keyof A]: Record<string, Record<string, string | number | boolean>> };
export function actionFields<A>(): ActionFields<A> {
  return GENERATED_FIELDS as unknown as ActionFields<A>;
}
