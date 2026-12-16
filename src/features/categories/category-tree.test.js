import { describe, expect, it } from 'vitest';

import { buildTree, flattenTree, orderCategories, subtreeHeight, subtreeIds } from '@/features/categories/category-tree';

const cat = (id, name, parentId = null) => ({ id, name, parentId });
const sample = [cat('s', 'Stationery'), cat('c', 'Colors', 's'), cat('w', 'Wax Color', 'c'), cat('t', 'Toys'), cat('o', 'Orphan', 'gone')];

describe('category tree', () => {
  it('nests to any depth and records each path', () => {
    const tree = buildTree(sample);
    expect(tree.map((node) => node.category.name)).toEqual(['Stationery', 'Toys', 'Orphan']);
    const wax = flattenTree(tree).find((node) => node.category.id === 'w');
    expect(wax.depth).toBe(3);
    expect(wax.path).toEqual(['Stationery', 'Colors', 'Wax Color']);
  });

  it('lists every category with its full path, parents first', () => {
    expect(orderCategories(sample).map((entry) => entry.label)).toEqual([
      'Stationery',
      'Stationery › Colors',
      'Stationery › Colors › Wax Color',
      'Toys',
      'Orphan',
    ]);
  });

  it('finds the ids and height of a subtree', () => {
    const [stationery] = buildTree(sample);
    expect(subtreeIds(stationery)).toEqual(['s', 'c', 'w']);
    expect(subtreeHeight(stationery)).toBe(3);
  });
});
