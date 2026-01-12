// plugin/figmapull.ts

type PageRole = "code-reference" | "design" | "unknown";



export function buildSnapshotFromFigma() {

  console.log("fileKey:", figma.fileKey);

 // if (!figma.fileKey) {
 //   throw new Error("figma.fileKey missing");
 // }

  const pages = figma.root.children.map(page => {
    let role: PageRole = "unknown";

    const pluginRole =
      page.getPluginData("sync-role") || page.getPluginData("role");

    if (pluginRole === "code-reference" || pluginRole === "design") {
      role = pluginRole;
    } else {
      const name = page.name.toLowerCase();
      if (name.startsWith("[code-reference]") || name.startsWith("code-reference:")) {
        role = "code-reference";
      } else {
        role = "design";
      }
    }

    

    return {
      id: page.id,
      name: page.name,
      role,
    };
  });

  return {
    version: "1.0.0",
    metadata: {
      generatedAt: new Date().toISOString(),
      figmaFileKey: figma.fileKey,
      figmaFileName: figma.root.name,
    },
    pages,
    components: [],
    variables: { collections: [] },
  };
}
