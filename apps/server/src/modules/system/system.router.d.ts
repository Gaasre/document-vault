export interface SystemDeps {
  version: string;
}
export declare function createSystemRouter(deps: SystemDeps): {
  info: import("@orpc/server").ImplementedProcedure<
    Record<never, never>,
    Record<never, never>,
    import("@orpc/contract").Schema<unknown, unknown>,
    import("zod").ZodObject<
      {
        name: import("zod").ZodLiteral<"Document Vault">;
        version: import("zod").ZodString;
      },
      import("zod/v4/core").$strip
    >,
    Record<never, never>,
    Record<never, never>
  >;
};
