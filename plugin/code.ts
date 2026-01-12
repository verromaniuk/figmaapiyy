import { buildSnapshotFromFigma } from "./figmapull";
import { applyLedger } from "./figmapush";

figma.showUI(__html__, { width: 420, height: 640 });

figma.ui.onmessage = (msg) => {
  try {
    if (msg.type === "assign-code-reference") {
      figma.currentPage.setPluginData("sync-role", "code-reference");
      figma.notify(
        `Page "${figma.currentPage.name}" set as code-reference`
      );
      return;
    }

    if (msg.type === "export-snapshot") {
      const snapshot = buildSnapshotFromFigma();
      figma.ui.postMessage({
        type: "snapshot-exported",
        snapshot: JSON.stringify(snapshot, null, 2)
      });
      return;
    }

    if (msg.type === "apply-ledger") {
      const ledger = JSON.parse(msg.ledger);
      const result = applyLedger(ledger, msg.dryRun);
      figma.ui.postMessage({
        type: "ledger-applied",
        result
      });
      return;
    }
  } catch (err: any) {
    figma.ui.postMessage({
      type: "error",
      message: (err.message !== null && err.message !== undefined) ? err.message : String(err)
    });
  }
};
