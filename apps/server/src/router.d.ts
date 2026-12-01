export interface RouterDeps {
  version: string;
}
/** Joins every feature module's slice of the contract into one oRPC router. */
export declare function createRouter(deps: RouterDeps): {
  system: {
    info: import("@orpc/server").Procedure<
      import("@orpc/server").MergedInitialContext<
        Record<never, never>,
        Record<never, never>,
        Record<never, never>
      >,
      Record<never, never>,
      import("@orpc/contract").Schema<unknown, unknown>,
      import("zod").ZodObject<
        {
          name: import("zod").ZodLiteral<"Document Vault">;
          version: import("zod").ZodString;
        },
        import("zod/v4/core").$strip
      >,
      import("@orpc/contract").MergedErrorMap<Record<never, never>, Record<never, never>>,
      Record<never, never>
    >;
  };
};
