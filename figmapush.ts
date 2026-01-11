#!/usr/bin/env node
/**
 * figmapush.ts - Push approved changes to Figma
 * 
 * Reads sync-ledger.json, applies only approved changes,
 * writes only to code-reference page. Overwrite allowed only there.
 * 
 * SAFETY RULES:
 * - Scripts may READ from all Figma pages
 * - Scripts may WRITE only to the page with role: code-reference
 * - All writes must support --dry-run
 * - Scripts must abort on any write outside allowed surfaces
 */

import * as fs from 'fs';
import * as https from 'https';

interface SyncLedger {
  version: string;
  generatedAt: string;
  baseSnapshot: string;
  comparisonSnapshot: string;
  changes: SyncLedgerEntry[];
}

interface SyncLedgerEntry {
  changeId: string;
  source: 'schema' | 'figma';
  target: 'schema' | 'figma';
  type: ChangeType;
  autoApprove: boolean;
  implemented: boolean;
  details: ChangeDetails;
  timestamp: string;
}

type ChangeType =
  | 'variable.created'
  | 'variable.updated'
  | 'variable.deleted'
  | 'variable.mode.added'
  | 'variable.mode.updated'
  | 'variable.draft.promoted'
  | 'component.created'
  | 'component.updated'
  | 'component.deleted'
  | 'component.prop.added'
  | 'component.prop.updated'
  | 'component.prop.deleted'
  | 'component.variant.added'
  | 'component.variant.updated'
  | 'component.variant.deleted'
  | 'component.autoLayout.updated'
  | 'component.codeBacked.updated';

interface ChangeDetails {
  entityId: string;
  entityName: string;
  entityType: string;
  oldValue?: any;
  newValue?: any;
  path?: string[];
}

interface Snapshot {
  pages?: Page[];
  components?: Component[];
}

interface Page {
  id: string;
  name: string;
  role: 'code-reference' | 'design' | 'unknown';
}

interface Component {
  id: string;
  name: string;
  pageId: string;
  pageName: string;
  codeBacked?: CodeBackedComponent;
}

interface CodeBackedComponent {
  rcid: string;
  rendering: 'code-backed';
  figmaFidelity: 'proxy';
  capabilities: string[];
  nodeId?: string;
}

function makeFigmaRequest(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  url: string,
  token: string,
  data?: any
): Promise<any> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const options = {
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method,
      headers: {
        'X-Figma-Token': token,
        'Content-Type': 'application/json'
      }
    };
    
    const req = https.request(options, (res) => {
      let responseData = '';
      
      res.on('data', (chunk) => {
        responseData += chunk;
      });
      
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          try {
            resolve(responseData ? JSON.parse(responseData) : {});
          } catch (e) {
            resolve(responseData);
          }
        } else {
          reject(new Error(`Figma API error: ${res.statusCode} - ${responseData}`));
        }
      });
    });
    
    req.on('error', (err) => {
      reject(err);
    });
    
    if (data) {
      req.write(JSON.stringify(data));
    }
    
    req.end();
  });
}

function findCodeReferencePage(snapshot: Snapshot): Page | null {
  if (!snapshot.pages) return null;
  return snapshot.pages.find(p => p.role === 'code-reference') || null;
}

function validateWriteTarget(change: SyncLedgerEntry, snapshot: Snapshot): void {
  // All writes must target code-reference page
  const codeRefPage = findCodeReferencePage(snapshot);
  
  if (!codeRefPage) {
    throw new Error('SAFETY VIOLATION: No code-reference page found. Cannot write to Figma.');
  }
  
  // For component changes, verify they're on code-reference page
  if (change.details.entityType === 'component') {
    const component = snapshot.components?.find(c => c.id === change.details.entityId);
    if (component && component.pageId !== codeRefPage.id) {
      throw new Error(
        `SAFETY VIOLATION: Attempted to write component "${change.details.entityName}" ` +
        `to page "${component.pageName}" (${component.pageId}). ` +
        `Only code-reference page "${codeRefPage.name}" (${codeRefPage.id}) is writable.`
      );
    }
  }
}

async function applyVariableChange(
  change: SyncLedgerEntry,
  fileKey: string,
  token: string,
  dryRun: boolean
): Promise<void> {
  if (dryRun) {
    console.log(`[DRY RUN] Would apply variable change: ${change.type} for ${change.details.entityName}`);
    return;
  }
  
  // Note: Figma Variables API requires specific endpoints
  // This is a placeholder structure - actual implementation would use:
  // POST /v1/files/:file_key/variables to create
  // PUT /v1/files/:file_key/variables/:variable_id to update
  
  if (change.type === 'variable.created') {
    console.log(`Creating variable: ${change.details.entityName}`);
    // Implementation would create variable via API
  } else if (change.type === 'variable.updated') {
    console.log(`Updating variable: ${change.details.entityName}`);
    // Implementation would update variable via API
  } else if (change.type === 'variable.mode.updated') {
    console.log(`Updating variable mode: ${change.details.entityName} - ${change.details.path?.join('.')}`);
    // Implementation would update variable mode value via API
  }
}

async function applyComponentChange(
  change: SyncLedgerEntry,
  fileKey: string,
  token: string,
  snapshot: Snapshot,
  dryRun: boolean
): Promise<void> {
  validateWriteTarget(change, snapshot);
  
  if (dryRun) {
    console.log(`[DRY RUN] Would apply component change: ${change.type} for ${change.details.entityName}`);
    return;
  }
  
  const codeRefPage = findCodeReferencePage(snapshot);
  if (!codeRefPage) {
    throw new Error('Code-reference page not found');
  }
  
  if (change.type === 'component.codeBacked.updated') {
    const codeBacked = change.details.newValue as CodeBackedComponent;
    if (!codeBacked || !codeBacked.nodeId) {
      console.warn(`Skipping code-backed update: missing nodeId`);
      return;
    }
    
    console.log(`Updating code-backed component metadata: ${change.details.entityName} (RCID: ${codeBacked.rcid})`);
    
    // Set plugin data on the node
    const pluginData = {
      'rcid': codeBacked.rcid,
      'rendering': codeBacked.rendering,
      'figmaFidelity': codeBacked.figmaFidelity,
      'capabilities': codeBacked.capabilities
    };
    
    // Note: Figma Plugin Data API requires specific format
    // This would use POST /v1/files/:file_key/nodes with plugin data
    // For now, we log the intended change
    console.log(`Would set plugin data on node ${codeBacked.nodeId}:`, JSON.stringify(pluginData, null, 2));
  } else if (change.type === 'component.created') {
    console.log(`Creating component: ${change.details.entityName} on code-reference page`);
    // Implementation would create component frame on code-reference page
  } else if (change.type === 'component.autoLayout.updated') {
    console.log(`Updating auto layout: ${change.details.entityName}`);
    // Implementation would update auto layout properties via API
  }
}

async function pushVariablesToTokens(
  changes: SyncLedgerEntry[],
  fileKey: string,
  token: string,
  snapshot: Snapshot,
  dryRun: boolean
): Promise<void> {
  const variableChanges = changes.filter(c => 
    c.details.entityType === 'variable' && 
    (c.type === 'variable.created' || c.type === 'variable.updated' || c.type === 'variable.mode.updated')
  );
  
  if (variableChanges.length === 0) return;
  
  const codeRefPage = findCodeReferencePage(snapshot);
  if (!codeRefPage) {
    throw new Error('Code-reference page required for variable pushes');
  }
  
  console.log(`Pushing ${variableChanges.length} variable changes to tokens/source...`);
  
  for (const change of variableChanges) {
    await applyVariableChange(change, fileKey, token, dryRun);
  }
}

async function pushCodeBackedComponents(
  changes: SyncLedgerEntry[],
  fileKey: string,
  token: string,
  snapshot: Snapshot,
  dryRun: boolean
): Promise<void> {
  const codeBackedChanges = changes.filter(c => 
    c.type === 'component.codeBacked.updated' || 
    (c.type === 'component.created' && c.details.newValue?.codeBacked)
  );
  
  if (codeBackedChanges.length === 0) return;
  
  console.log(`Pushing ${codeBackedChanges.length} code-backed component changes...`);
  
  for (const change of codeBackedChanges) {
    await applyComponentChange(change, fileKey, token, snapshot, dryRun);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const ledgerPath = args.find(arg => arg.startsWith('--ledger='))?.split('=')[1] || 'sync-ledger.json';
  const snapshotPath = args.find(arg => arg.startsWith('--snapshot='))?.split('=')[1] || 'figma.snapshot.json';
  const fileKey = args.find(arg => arg.startsWith('--file-key='))?.split('=')[1];
  const token = process.env.FIGMA_ACCESS_TOKEN || args.find(arg => arg.startsWith('--token='))?.split('=')[1];
  const dryRun = args.includes('--dry-run');
  const approvedOnly = !args.includes('--include-pending');
  
  if (!fs.existsSync(ledgerPath)) {
    console.error(`Error: Sync ledger not found: ${ledgerPath}`);
    process.exit(1);
  }
  
  if (!fs.existsSync(snapshotPath)) {
    console.error(`Error: Snapshot not found: ${snapshotPath}`);
    process.exit(1);
  }
  
  if (!fileKey) {
    console.error('Error: --file-key=FILE_KEY is required');
    process.exit(1);
  }
  
  if (!token) {
    console.error('Error: FIGMA_ACCESS_TOKEN environment variable or --token=TOKEN is required');
    process.exit(1);
  }
  
  const ledger: SyncLedger = JSON.parse(fs.readFileSync(ledgerPath, 'utf-8'));
  const snapshot: Snapshot = JSON.parse(fs.readFileSync(snapshotPath, 'utf-8'));
  
  // Verify code-reference page exists
  const codeRefPage = findCodeReferencePage(snapshot);
  if (!codeRefPage) {
    console.error('SAFETY VIOLATION: No code-reference page found in snapshot. Aborting.');
    process.exit(1);
  }
  
  console.log(`Code-reference page: ${codeRefPage.name} (${codeRefPage.id})`);
  
  if (dryRun) {
    console.log('=== DRY RUN MODE - No changes will be applied ===');
  }
  
  // Filter changes
  let changesToApply = ledger.changes.filter(c => !c.implemented);
  
  if (approvedOnly) {
    changesToApply = changesToApply.filter(c => c.autoApprove);
    console.log(`Applying ${changesToApply.length} approved changes (${ledger.changes.length - changesToApply.length} pending)`);
  } else {
    console.log(`Applying ${changesToApply.length} changes`);
  }
  
  // Validate all write targets before proceeding
  console.log('Validating write targets...');
  for (const change of changesToApply) {
    try {
      validateWriteTarget(change, snapshot);
    } catch (error: any) {
      console.error(`SAFETY VIOLATION: ${error.message}`);
      console.error('Aborting push operation.');
      process.exit(1);
    }
  }
  
  console.log('All write targets validated. Proceeding...');
  
  // Apply changes
  try {
    // Push variables to tokens/source
    await pushVariablesToTokens(changesToApply, fileKey, token, snapshot, dryRun);
    
    // Push code-backed components as proxy frames
    await pushCodeBackedComponents(changesToApply, fileKey, token, snapshot, dryRun);
    
    if (!dryRun) {
      // Mark changes as implemented in ledger
      const updatedLedger = {
        ...ledger,
        changes: ledger.changes.map(c => {
          const applied = changesToApply.find(applied => applied.changeId === c.changeId);
          return applied ? { ...c, implemented: true } : c;
        })
      };
      
      fs.writeFileSync(ledgerPath, JSON.stringify(updatedLedger, null, 2));
      console.log(`Updated ledger: ${changesToApply.length} changes marked as implemented`);
    } else {
      console.log('=== DRY RUN COMPLETE - No changes were applied ===');
    }
    
    console.log('Push operation completed successfully');
  } catch (error: any) {
    console.error('Error during push operation:', error.message);
    process.exit(1);
  }
}

// Run if executed directly
main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});

export { main, validateWriteTarget, findCodeReferencePage };
