/**
 * The contract implementer every feature module builds its procedures from.
 * Request context (the signed-in session) is added here when auth lands.
 */
export declare const os: import("@orpc/server").Implementer<
  {
    system: {
      info: import("@orpc/contract").ContractProcedureBuilderWithOutput<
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
  },
  Record<never, never>,
  Record<never, never>
>;
