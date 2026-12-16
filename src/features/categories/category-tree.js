/** Deepest nesting the server allows. */
export const MAX_DEPTH = 10;

export const PATH_SEPARATOR = ' › ';

/**
 * Turns the flat list into a tree of any depth. Each node is `{ category, children, depth, path }`
 * where `path` is the list of names from the top level down. A category whose parent is missing
 * from the list is treated as top-level, so nothing ever disappears.
 */
export function buildTree(categories) {
  const ids = new Set(categories.map((category) => category.id));
  const childrenOf = new Map();
  for (const category of categories) {
    if (category.parentId !== null && ids.has(category.parentId)) {
      childrenOf.set(category.parentId, [...(childrenOf.get(category.parentId) ?? []), category]);
    }
  }
  const make = (category, parentPath, depth) => {
    const path = [...parentPath, category.name];
    return {
      category,
      depth,
      path,
      children: (childrenOf.get(category.id) ?? []).map((child) => make(child, path, depth + 1)),
    };
  };
  return categories.filter((category) => category.parentId === null || !ids.has(category.parentId)).map((root) => make(root, [], 1));
}

/** Every node, parents before their children. */
export function flattenTree(nodes) {
  return nodes.flatMap((node) => [node, ...flattenTree(node.children)]);
}

/** The node's own category id followed by the ids of everything below it. */
export function subtreeIds(node) {
  return flattenTree([node]).map((entry) => entry.category.id);
}

/** How many levels the subtree has, counting the node itself. */
export function subtreeHeight(node) {
  return 1 + Math.max(0, ...node.children.map(subtreeHeight));
}

/**
 * Every category as a flat list in reading order, for pickers and filters.
 * `label` is the full path, e.g. "Stationery › Colors › Wax Color".
 */
export function orderCategories(categories) {
  return flattenTree(buildTree(categories)).map((node) => ({
    category: node.category,
    label: node.path.join(PATH_SEPARATOR),
    depth: node.depth,
  }));
}

/** Kept for callers that only need top-level groups. */
export function groupCategories(categories) {
  return buildTree(categories).map((node) => ({ parent: node.category, children: node.children.map((child) => child.category) }));
}
