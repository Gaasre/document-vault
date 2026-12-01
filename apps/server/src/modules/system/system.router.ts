import { os } from "../../orpc";

export interface SystemDeps {
  version: string;
  maxUploadBytes: number;
}

export function createSystemRouter(deps: SystemDeps) {
  return {
    info: os.system.info.handler(() => ({
      name: "Document Vault" as const,
      version: deps.version,
      maxUploadBytes: deps.maxUploadBytes,
    })),
  };
}
