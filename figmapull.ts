#!/usr/bin/env node
/**
 * figmapull.ts - Pull data from Figma
 *
 * Reads all pages, variable collections (if present), component props,
 * auto layout values, and component metadata.
 * Writes figma.snapshot.json. Never mutates Figma.
 */

import 'dotenv/config';

import * as fs from 'fs';
import * as https from 'https';

/* =========================
   Types
========================= */

interface FigmaFileResponse {
  document: FigmaNode;
  name: string;
}

interface FigmaNode {
  id: string;
  name: string;
  type: string;
  children?: FigmaNode[];
  pluginData?: Record<string, any>;
  layoutMode?: 'HORIZONTAL' | 'VERTICAL' | 'NONE';
  paddingLeft?: number;
  paddingRight?: number;
  paddingTop?: number;
  paddingBottom?: number;
  itemSpacing?: number;
  primaryAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'SPACE_BETWEEN';
  counterAxisAlignItems?: 'MIN' | 'CENTER' | 'MAX' | 'STRETCH';
  componentPropertyDefinitions?: Record<string, FigmaComponentProperty>;
  variantProperties?: Record<string, string>;
}

interface FigmaComponentProperty {
  type: 'BOOLEAN' | 'TEXT' | 'INSTANCE_SWAP' | 'VARIANT';
  defaultValue?: any;
  variantOptions?: string[];
}

interface FigmaVariableCollection {
  id: string;
  name: string;
  modes: { modeId: string; name: string }[];
}

interface FigmaVariable {
  id: string;
  name: string;
  variableCollectionId: string;
  resolvedType: 'COLOR' | 'FLOAT' | 'STRING' | 'BOOLEAN';
  valuesByMode: Record<string, any>;
}

/* =========================
   Snapshot Types
========================= */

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
  pages: Page[];
}

interface VariableCollection {
  id: string;
  name: string;
  modes: { id: string; name: string }[];
  variables: Variable[];
}

interface Variable {
  id: string;
  name: string;
  type: string;
  modes: Record<string, any>;
  authority: 'designer';
}

interface Component {
  id: string;
  name: string;
  type: 'standard' | 'code-backed';
  pageId: string;
  pageName: string;
  props?: ComponentProp[];
  autoLayout?: AutoLayout;
  codeBacked?: CodeBackedComponent;
}

interface ComponentProp {
  name: string;
  type: string;
  defaultValue?: any;
  variantOptions?: string[];
}

interface AutoLayout {
  direction?: 'HORIZONTAL' | 'VERTICAL';
  gap?: number;
  padding?: Padding;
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
}

interface Page {
  id: string;
  name: string;
  role: 'code-reference' | 'design' | 'unknown';
}

/* =========================
   Helpers
========================= */

function makeFigmaRequest(url: string, token: string): Promise<any> {
  return new Promise((resolve, reject) => {
    https.get(
      url,
      { headers: { 'X-Figma-Token': token } },
      res => {
        let data = '';
        res.on('data', chunk => (data += chunk));
        res.on('end', () => {
          if (res.statusCode === 200) {
            resolve(JSON.parse(data));
          } else {
            reject(new Error(`Figma API error: ${res.statusCode} - ${data}`));
          }
        });
      }
    ).on('error', reject);
  });
}

async function fetchFigmaFile(fileKey: string, token: string): Promise<FigmaFileResponse> {
  return makeFigmaRequest(`https://api.figma.com/v1/files/${fileKey}`, token);
}

/**
 * Safe variable fetch:
 * - returns empty collections if variables do not exist
 * - never fails the whole pull
 */
async function safeFetchVariables(
  fileKey: string,
  token: string
): Promise<{ collections: FigmaVariableCollection[]; variables: FigmaVariable[] }> {
  const url = `https://api.figma.com/v1/files/${fileKey}/variables/local`;
  try {
    const res = await makeFigmaRequest(url, token);
    return {
      collections: res.meta?.variableCollections || [],
      variables: res.meta?.variables || []
    };
  } catch (err: any) {
    console.warn(
      '[figma-pull] No local variables found or variable API unavailable. Continuing without variables.'
    );
    return { collections: [], variables: [] };
  }
}

function determinePageRole(node: FigmaNode): 'code-reference' | 'design' | 'unknown' {
  const name = node.name.toLowerCase();
  if (name.includes('code')) return 'code-reference';
  if (name.includes('design')) return 'design';
  return 'unknown';
}

function extractAutoLayout(node: FigmaNode): AutoLayout | undefined {
  if (!node.layoutMode || node.layoutMode === 'NONE') return undefined;

  const padding: Padding = {
    top: node.paddingTop,
    right: node.paddingRight,
    bottom: node.paddingBottom,
    left: node.paddingLeft
  };

  return {
    direction: node.layoutMode,
    gap: node.itemSpacing,
    padding
  };
}

function extractCodeBackedMetadata(node: FigmaNode): CodeBackedComponent | undefined {
  const rcid = node.pluginData?.rcid;
  if (!rcid) return undefined;

  return {
    rcid,
    rendering: 'code-backed',
    figmaFidelity: 'proxy',
    capabilities: node.pluginData?.capabilities || []
  };
}

function traverse(
  node: FigmaNode,
  pages: Page[],
  components: Component[],
  currentPage?: Page
) {
  if (node.type === 'PAGE') {
    const page: Page = {
      id: node.id,
      name: node.name,
      role: determinePageRole(node)
    };
    pages.push(page);
    node.children?.forEach(c => traverse(c, pages, components, page));
    return;
  }

  if (node.type === 'COMPONENT') {
    const codeBacked = extractCodeBackedMetadata(node);
    components.push({
      id: node.id,
      name: node.name,
      type: codeBacked ? 'code-backed' : 'standard',
      pageId: currentPage?.id || '',
      pageName: currentPage?.name || '',
      props: node.componentPropertyDefinitions
        ? Object.entries(node.componentPropertyDefinitions).map(([name, p]) => ({
            name,
            type: p.type,
            defaultValue: p.defaultValue,
            variantOptions: p.variantOptions
          }))
        : [],
      autoLayout: extractAutoLayout(node),
      codeBacked
    });
  }

  node.children?.forEach(c => traverse(c, pages, components, currentPage));
}

/* =========================
   Main
========================= */

async function main() {
  const args = process.argv.slice(2);
  const fileKey = args.find(a => a.startsWith('--file-key='))?.split('=')[1];
  const token = process.env.FIGMA_ACCESS_TOKEN;

  if (!fileKey) throw new Error('--file-key is required');
  if (!token) throw new Error('FIGMA_ACCESS_TOKEN is required');

  console.log('Fetching Figma file...');
  const file = await fetchFigmaFile(fileKey, token);

  console.log('Fetching variables (if any)...');
  const { collections, variables } = await safeFetchVariables(fileKey, token);

  const variableCollections: VariableCollection[] = collections.map(c => ({
    id: c.id,
    name: c.name,
    modes: c.modes.map(m => ({ id: m.modeId, name: m.name })),
    variables: variables
      .filter(v => v.variableCollectionId === c.id)
      .map(v => ({
        id: v.id,
        name: v.name,
        type: v.resolvedType,
        modes: v.valuesByMode,
        authority: 'designer'
      }))
  }));

  const pages: Page[] = [];
  const components: Component[] = [];
  traverse(file.document, pages, components);

  const snapshot: Snapshot = {
    version: '1.0.0',
    metadata: {
      generatedAt: new Date().toISOString(),
      figmaFileKey: fileKey,
      figmaFileName: file.name
    },
    variables: { collections: variableCollections },
    components,
    pages
  };

  fs.writeFileSync('figma.snapshot.json', JSON.stringify(snapshot, null, 2));
  console.log(
    `Snapshot written. Pages: ${pages.length}, Variable collections: ${variableCollections.length}, Components: ${components.length}`
  );
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
