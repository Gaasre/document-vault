/**
 * The API contract, written once and shared: the server implements it and the
 * web app calls it through a typed client. Schemas and procedure shapes only,
 * so nothing here pulls server code into the browser bundle.
 */
import type { ContractRouterClient } from "@orpc/contract";
import { system } from "./system";

export const contract = {
  system,
};

export type Contract = typeof contract;

/** The typed client the web app and the server's tests use. */
export type ApiClient = ContractRouterClient<Contract>;

export { type SystemInfo, SystemInfoSchema } from "./system";
