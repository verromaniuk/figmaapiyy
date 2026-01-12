// core/figmapull.ts

export type PageRole = "code-reference" | "design" | "unknown";

export interface Snapshot {
  version: string;
  metadata: {
    generatedAt: string;
    figmaFileKey: string;
    figmaFileName?: string;
  };
  pages: {
    id: string;
    name: string;
    role: PageRole;
  }[];
  components: any[];
  variables: {
    collections: any[];
  };
}

export function buildSnapshot(input: {
  fileKey: string;
  fileName: string;
  pages: Snapshot["pages"];
  components: any[];
  variables: Snapshot["variables"];
}): Snapshot {
  return {
    version: "1.0.0",
    metadata: {
      generatedAt: new Date().toISOString(),
      figmaFileKey: input.fileKey,
      figmaFileName: input.fileName,
    },
    pages: input.pages,
    components: input.components,
    variables: input.variables,
  };
}
