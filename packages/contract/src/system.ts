import { oc } from "@orpc/contract";
import { z } from "zod";

export const SystemInfoSchema = z.object({
  name: z.literal("Document Vault"),
  version: z.string().min(1),
});

export type SystemInfo = z.infer<typeof SystemInfoSchema>;

/** Facts about the running server that are safe to show before sign-in. */
export const system = {
  info: oc.output(SystemInfoSchema),
};
