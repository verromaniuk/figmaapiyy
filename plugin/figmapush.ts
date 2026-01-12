// plugin/figmapush.ts

function findCodeReferencePage(): PageNode {
  for (const page of figma.root.children) {
    const role =
      page.getPluginData("sync-role") || page.getPluginData("role");

    if (role === "code-reference") return page;

    const name = page.name.toLowerCase();
    if (name.startsWith("[code-reference]") || name.startsWith("code-reference:")) {
      return page;
    }
  }
  throw new Error("No code-reference page found");
}

function assertWritable(node: BaseNode) {
  let current: BaseNode | null = node;
  while (current && current.type !== "PAGE") {
    current = current.parent;
  }
  const codePage = findCodeReferencePage();
  if (!current || current.id !== codePage.id) {
    throw new Error(
      `SAFETY VIOLATION: Attempted write outside code-reference page`
    );
  }
}

export function applyLedger(ledger: any, dryRun = true) {
  const results = { applied: 0, failed: 0, errors: [] as string[] };

  for (const change of ledger.changes || []) {
    if (change.implemented) continue;
    if (change.target !== "figma") continue;

    if (change.type === "component.created") {
      var pages = figma.root.children;
      var codePage = null;
    
      for (var i = 0; i < pages.length; i++) {
        if (pages[i].getPluginData("sync-role") === "code-reference") {
          codePage = pages[i];
          break;
        }
      }
    
      if (!codePage) {
        throw new Error("No code-reference page found");
      }
    
      if (dryRun) {
        results.applied++;
        continue;
      }
    
      var frame = figma.createFrame();
      frame.name = change.details.entityName || "Code Component";
      frame.resize(300, 120);
      frame.visible = true;
      frame.opacity = 1;
      frame.locked = false;
      frame.fills = [
        { type: "SOLID", color: { r: 0.95, g: 0.95, b: 0.95 } }
      ];
    
      codePage.appendChild(frame);
    
      var component = figma.createComponentFromNode(frame);
      codePage.appendChild(component);
    
      var rcid =
        change.details.newValue &&
        change.details.newValue.codeBacked &&
        change.details.newValue.codeBacked.rcid;
    
      if (rcid) {
        component.setPluginData("rcid", rcid);
        component.setPluginData("source", "schema");
        component.setPluginData("fidelity", "proxy");
      }
    
      component.x = 0;
      component.y = 0;
    
      figma.currentPage = codePage;
      figma.viewport.scrollAndZoomIntoView([component]);
    
      results.applied++;
      continue;
    }
    
    

    try {
      if (change.details && change.details.entityId) {
        const node = figma.getNodeById(change.details.entityId);
        if (!node) continue;

        assertWritable(node);

        if (!dryRun) {
          // real mutation would go here
        }

        results.applied++;
      }
    } catch (err: any) {
      results.failed++;
      results.errors.push(err.message);
    }
  }

  return results;
}

