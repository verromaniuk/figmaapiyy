#!/usr/bin/env node
/**
 * sync.ts - Decision-only sync script
 * 
 * Reads snapshots, diffs schema vs figma, classifies changes,
 * and produces sync-ledger.json. NEVER calls external APIs.
 */


import 'dotenv/config';

import * as fs from 'fs';
import * as path from 'path';
import { createHash } from 'crypto';

interface Snapshot {
  version: string;
  metadata: {
    generatedAt: string;
    figmaFileKey: string;
    figmaFileName?: string;
  };
  variables: {
    collections: VariableCollection[];
  };
  components: Component[];
  pages?: Page[];
}

interface VariableCollection {
  id: string;
  name: string;
  modes: VariableMode[];
  variables: Variable[];
}

interface VariableMode {
  id: string;
  name: string;
}

interface Variable {
  id: string;
  name: string;
  type: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
  modes: Record<string, any>;
  authority: 'system' | 'designer';
  isDraft?: boolean;
  sourceVariableId?: string;
}

interface Component {
  id: string;
  name: string;
  type: 'standard' | 'code-backed';
  pageId: string;
  pageName: string;
  props?: ComponentProp[];
  variants?: Variant[];
  autoLayout?: AutoLayout;
  codeBacked?: CodeBackedComponent;
}

interface ComponentProp {
  name: string;
  type: string;
  defaultValue?: any;
  variantOptions?: string[];
}

interface Variant {
  id: string;
  properties: Record<string, any>;
}

interface AutoLayout {
  direction?: 'HORIZONTAL' | 'VERTICAL';
  gap?: number;
  padding?: Padding;
  align?: string;
  justify?: string;
}

interface Padding {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
  all?: number;
}

interface CodeBackedComponent {
  rcid: string;
  rendering: 'code-backed';
  figmaFidelity: 'proxy';
  capabilities: string[];
  nodeId?: string;
}

interface Page {
  id: string;
  name: string;
  role: 'code-reference' | 'design' | 'unknown';
  pluginData?: Record<string, any>;
}

interface SyncLedgerEntry {
  changeId: string;
  source: 'schema' | 'figma';
  target: 'schema' | 'figma';
  type: ChangeType;
  autoApprove: boolean;
  implemented: false;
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

interface SyncLedger {
  version: string;
  generatedAt: string;
  baseSnapshot: string;
  comparisonSnapshot: string;
  changes: SyncLedgerEntry[];
}

function generateChangeId(entry: Omit<SyncLedgerEntry, 'changeId' | 'timestamp'>): string {
  const content = JSON.stringify(entry);
  return createHash('sha256').update(content).digest('hex').substring(0, 16);
}

function shouldAutoApprove(change: SyncLedgerEntry): boolean {
  // Auto-approve safe changes
  if (change.type === 'variable.draft.promoted') return true;
  if (change.type === 'component.prop.added') return true;
  if (change.type === 'component.autoLayout.updated') return true;
  
  // System authority changes are generally safe
  if (change.details.entityType === 'variable' && change.source === 'schema') {
    const details = change.details as any;
    if (details.oldValue?.authority === 'system' || details.newValue?.authority === 'system') {
      return true;
    }
  }
  
  return false;
}

function diffVariables(
  oldVars: Variable[],
  newVars: Variable[],
  changes: SyncLedgerEntry[],
  source: 'schema' | 'figma',
  target: 'schema' | 'figma'
): void {
  const oldMap = new Map(oldVars.map(v => [v.id, v]));
  const newMap = new Map(newVars.map(v => [v.id, v]));
  
  // Find created variables
  for (const [id, variable] of newMap) {
    if (!oldMap.has(id)) {
      changes.push({
        changeId: '',
        source,
        target,
        type: 'variable.created',
        autoApprove: false,
        implemented: false,
        details: {
          entityId: id,
          entityName: variable.name,
          entityType: 'variable',
          newValue: variable
        },
        timestamp: ''
      });
    }
  }
  
  // Find deleted variables
  for (const [id, variable] of oldMap) {
    if (!newMap.has(id)) {
      changes.push({
        changeId: '',
        source,
        target,
        type: 'variable.deleted',
        autoApprove: false,
        implemented: false,
        details: {
          entityId: id,
          entityName: variable.name,
          entityType: 'variable',
          oldValue: variable
        },
        timestamp: ''
      });
    }
  }
  
  // Find updated variables
  for (const [id, oldVar] of oldMap) {
    const newVar = newMap.get(id);
    if (newVar) {
      // Check for value changes in modes
      const oldModes = Object.keys(oldVar.modes || {});
      const newModes = Object.keys(newVar.modes || {});
      
      // Mode additions
      for (const modeId of newModes) {
        if (!oldModes.includes(modeId)) {
          changes.push({
            changeId: '',
            source,
            target,
            type: 'variable.mode.added',
            autoApprove: false,
            implemented: false,
            details: {
              entityId: id,
              entityName: oldVar.name,
              entityType: 'variable',
              path: ['modes', modeId],
              newValue: newVar.modes[modeId]
            },
            timestamp: ''
          });
        } else if (JSON.stringify(oldVar.modes[modeId]) !== JSON.stringify(newVar.modes[modeId])) {
          changes.push({
            changeId: '',
            source,
            target,
            type: 'variable.updated',
            autoApprove: false,
            implemented: false,
            details: {
              entityId: id,
              entityName: oldVar.name,
              entityType: 'variable',
              path: ['modes', modeId],
              oldValue: oldVar.modes[modeId],
              newValue: newVar.modes[modeId]
            },
            timestamp: ''
          });
        }
      }
      
      // Check for draft promotion
      if (oldVar.isDraft && !newVar.isDraft && newVar.sourceVariableId) {
        changes.push({
          changeId: '',
          source,
          target,
          type: 'variable.draft.promoted',
          autoApprove: true,
          implemented: false,
          details: {
            entityId: id,
            entityName: oldVar.name,
            entityType: 'variable',
            oldValue: oldVar,
            newValue: newVar
          },
          timestamp: ''
        });
      }
      
      // Check for other property changes
      if (oldVar.authority !== newVar.authority ||
          oldVar.type !== newVar.type ||
          oldVar.name !== newVar.name) {
        changes.push({
          changeId: '',
          source,
          target,
          type: 'variable.updated',
          autoApprove: false,
          implemented: false,
          details: {
            entityId: id,
            entityName: oldVar.name,
            entityType: 'variable',
            oldValue: oldVar,
            newValue: newVar
          },
          timestamp: ''
        });
      }
    }
  }
}

function diffComponents(
  oldComponents: Component[],
  newComponents: Component[],
  changes: SyncLedgerEntry[],
  source: 'schema' | 'figma',
  target: 'schema' | 'figma'
): void {
  const oldMap = new Map(oldComponents.map(c => [c.id, c]));
  const newMap = new Map(newComponents.map(c => [c.id, c]));
  
  // Find created components
  for (const [id, component] of newMap) {
    if (!oldMap.has(id)) {
      changes.push({
        changeId: '',
        source,
        target,
        type: 'component.created',
        autoApprove: false,
        implemented: false,
        details: {
          entityId: id,
          entityName: component.name,
          entityType: 'component',
          newValue: component
        },
        timestamp: ''
      });
    }
  }
  
  // Find deleted components
  for (const [id, component] of oldMap) {
    if (!newMap.has(id)) {
      changes.push({
        changeId: '',
        source,
        target,
        type: 'component.deleted',
        autoApprove: false,
        implemented: false,
        details: {
          entityId: id,
          entityName: component.name,
          entityType: 'component',
          oldValue: component
        },
        timestamp: ''
      });
    }
  }
  
  // Find updated components
  for (const [id, oldComp] of oldMap) {
    const newComp = newMap.get(id);
    if (newComp) {
      // Diff props
      const oldProps = oldComp.props || [];
      const newProps = newComp.props || [];
      const oldPropsMap = new Map(oldProps.map(p => [p.name, p]));
      const newPropsMap = new Map(newProps.map(p => [p.name, p]));
      
      for (const [propName, newProp] of newPropsMap) {
        if (!oldPropsMap.has(propName)) {
          changes.push({
            changeId: '',
            source,
            target,
            type: 'component.prop.added',
            autoApprove: true,
            implemented: false,
            details: {
              entityId: id,
              entityName: oldComp.name,
              entityType: 'component',
              path: ['props', propName],
              newValue: newProp
            },
            timestamp: ''
          });
        } else {
          const oldProp = oldPropsMap.get(propName)!;
          if (JSON.stringify(oldProp) !== JSON.stringify(newProp)) {
            changes.push({
              changeId: '',
              source,
              target,
              type: 'component.prop.updated',
              autoApprove: false,
              implemented: false,
              details: {
                entityId: id,
                entityName: oldComp.name,
                entityType: 'component',
                path: ['props', propName],
                oldValue: oldProp,
                newValue: newProp
              },
              timestamp: ''
            });
          }
        }
      }
      
      for (const [propName] of oldPropsMap) {
        if (!newPropsMap.has(propName)) {
          changes.push({
            changeId: '',
            source,
            target,
            type: 'component.prop.deleted',
            autoApprove: false,
            implemented: false,
            details: {
              entityId: id,
              entityName: oldComp.name,
              entityType: 'component',
              path: ['props', propName],
              oldValue: oldPropsMap.get(propName)
            },
            timestamp: ''
          });
        }
      }
      
      // Diff auto layout
      if (JSON.stringify(oldComp.autoLayout) !== JSON.stringify(newComp.autoLayout)) {
        changes.push({
          changeId: '',
          source,
          target,
          type: 'component.autoLayout.updated',
          autoApprove: true,
          implemented: false,
          details: {
            entityId: id,
            entityName: oldComp.name,
            entityType: 'component',
            path: ['autoLayout'],
            oldValue: oldComp.autoLayout,
            newValue: newComp.autoLayout
          },
          timestamp: ''
        });
      }
      
      // Diff code-backed metadata
      if (oldComp.codeBacked || newComp.codeBacked) {
        if (JSON.stringify(oldComp.codeBacked) !== JSON.stringify(newComp.codeBacked)) {
          changes.push({
            changeId: '',
            source,
            target,
            type: 'component.codeBacked.updated',
            autoApprove: false,
            implemented: false,
            details: {
              entityId: id,
              entityName: oldComp.name,
              entityType: 'component',
              path: ['codeBacked'],
              oldValue: oldComp.codeBacked,
              newValue: newComp.codeBacked
            },
            timestamp: ''
          });
        }
      }
    }
  }
}

function main() {
  const args = process.argv.slice(2);

  const projectArg = args.find(arg => arg.startsWith('--project='))?.split('=')[1];

  if (!projectArg) {
    console.error('Error: --project=PATH is required');
    process.exit(1);
  }

  const projectPath = path.resolve(projectArg);

  const componentsSchemaPath = path.join(projectPath, 'components.schema.json');
  const tokensSchemaPath = path.join(projectPath, 'tokens.schema.json');

  if (!fs.existsSync(componentsSchemaPath)) {
    console.error(`Missing components.schema.json at ${componentsSchemaPath}`);
    process.exit(1);
  }

  if (!fs.existsSync(tokensSchemaPath)) {
    console.error(`Missing tokens.schema.json at ${tokensSchemaPath}`);
    process.exit(1);
  }

  const componentsSchema = JSON.parse(
    fs.readFileSync(componentsSchemaPath, 'utf-8')
  );

  const tokensSchema = JSON.parse(
    fs.readFileSync(tokensSchemaPath, 'utf-8')
  );


  const baseSnapshotPath = args.find(arg => arg.startsWith('--base='))?.split('=')[1] || 'figma.snapshot.json';
  const comparisonSnapshotPath = args.find(arg => arg.startsWith('--comparison='))?.split('=')[1] || 'figma.snapshot.json';
  const outputPath = args.find(arg => arg.startsWith('--output='))?.split('=')[1] || 'sync-ledger.json';
  
  if (!fs.existsSync(baseSnapshotPath)) {
    console.error(`Error: Base snapshot not found: ${baseSnapshotPath}`);
    process.exit(1);
  }
  
  if (!fs.existsSync(comparisonSnapshotPath)) {
    console.error(`Error: Comparison snapshot not found: ${comparisonSnapshotPath}`);
    process.exit(1);
  }
  
  const baseSnapshot: Snapshot = JSON.parse(fs.readFileSync(baseSnapshotPath, 'utf-8'));
  const comparisonSnapshot: Snapshot = {
    version: 'schema',
    metadata: {
      generatedAt: new Date().toISOString(),
      figmaFileKey: baseSnapshot.metadata.figmaFileKey,
      figmaFileName: baseSnapshot.metadata.figmaFileName
    },
    variables: {
      collections: [
        {
          id: tokensSchema.collection,
          name: tokensSchema.collection,
          modes: (tokensSchema.modes || []).map((m: string) => ({
            id: m,
            name: m
          })),
          variables: Object.entries(tokensSchema.variables || {}).map(
            ([name, v]: any) => ({
              id: name,
              name,
              type:
                v.type === 'color'
                  ? 'COLOR'
                  : v.type === 'number'
                  ? 'FLOAT'
                  : 'STRING',
              modes: v.valuesByMode || { default: v.value },
              authority: 'system'
            })
          )
        }
      ]
    },
    components: (componentsSchema.components || []).map((c: any) => ({
      id: c.id,
      name: c.name,
      type: 'code-backed',
      pageId: 'code-reference',
      pageName: 'Code Reference',
      props: Object.entries(c.props || {}).map(([name, p]: any) => ({
        name,
        type: p.type
      })),
      autoLayout: c.layout,
      codeBacked: {
        rcid: c.rcid,
        rendering: 'code-backed',
        figmaFidelity: 'proxy',
        capabilities: c.capabilities || []
      }
    }))
  };
  
  const changes: SyncLedgerEntry[] = [];
  
  // Extract all variables from collections
  const baseVariables: Variable[] = baseSnapshot.variables.collections.flatMap(c => c.variables);
  const comparisonVariables: Variable[] = comparisonSnapshot.variables.collections.flatMap(c => c.variables);
  
  // Diff variables (assuming base is figma, comparison is schema)
  diffVariables(
    baseVariables,
    comparisonVariables,
    changes,
    'schema',
    'figma'
  );
  
  diffComponents(
    baseSnapshot.components || [],
    comparisonSnapshot.components || [],
    changes,
    'schema',
    'figma'
  );
  
  
  // Generate change IDs and timestamps, determine auto-approve
  const now = new Date().toISOString();
  for (const change of changes) {
    change.changeId = generateChangeId(change);
    change.timestamp = now;
    change.autoApprove = shouldAutoApprove(change);
  }
  
  const ledger: SyncLedger = {
    version: '1.0.0',
    generatedAt: now,
    baseSnapshot: path.resolve(baseSnapshotPath),
    comparisonSnapshot: path.resolve(comparisonSnapshotPath),
    changes
  };
  
  fs.writeFileSync(outputPath, JSON.stringify(ledger, null, 2));
  console.log(`Sync ledger written to ${outputPath}`);
  console.log(`Found ${changes.length} changes (${changes.filter(c => c.autoApprove).length} auto-approve)`);
}

main();

export { main, generateChangeId, shouldAutoApprove, diffVariables, diffComponents };
