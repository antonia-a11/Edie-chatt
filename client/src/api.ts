// Typed RPC client (standalone). Types come from server/src/actions.ts —
// type-only, so the client bundle never pulls in server runtime.
// Requests go through plain fetch('/actions') via ./sdk-client.
import type { Actions } from "../../server/src/actions";
import { createActionClient } from "./sdk-client";

export const api = createActionClient<typeof Actions>();

export type { ApiRequest, ApiResponse } from "./sdk-client";
