import { describe, expect, it } from 'vitest';

import { categoryOptions, changedTabs, chooseCategory, findProblems, mainCategories, moveItem, removeItem, replaceItem, SECTIONS, tabOfField } from '@/features/website/home-page-model';

const categories = [
  { id: 't', name: 'Toys', parentId: null, isActive: true },
  { id: 's', name: 'Soft toys', parentId: 't', isActive: true },
  { id: 'o', name: 'Old stock', parentId: null, isActive: false },
];
const draft = (change = {}) => ({
  banner: { heading: 'Hello', text: '', primaryButton: { label: 'Shop now', target: 'SHOP', categoryId: null }, secondaryButton: null, image: null },
  collections: { title: 'Occasions', text: '', items: [{ categoryId: 't', title: 'Toys', text: '', imageUrl: null }] },
  rows: [{ categoryId: 's', title: 'Soft toys', text: '' }],
  sections: Object.keys(SECTIONS).map((key) => ({ key, visible: true })),
  ...change,
});

describe('website home page rules', () => {
  it('finds nothing wrong with a complete page, or with no collections and rows at all', () => {
    expect(findProblems(draft())).toEqual({});
    expect(findProblems(draft({ collections: { title: 'Occasions', text: '', items: [] }, rows: [] }))).toEqual({});
  });

  it('names every missing field the way the server does', () => {
    const { banner } = draft();
    const problems = findProblems(
      draft({
        banner: { ...banner, heading: '  ', primaryButton: { label: '', target: 'CATEGORY', categoryId: null } },
        collections: { title: '', text: '', items: [{ categoryId: '', title: '', text: '', imageUrl: null }] },
        rows: [{ categoryId: 's', title: ' ', text: '' }],
      })
    );
    expect(Object.keys(problems).sort()).toEqual([
      'content.banner.heading',
      'content.banner.primaryButton.categoryId',
      'content.banner.primaryButton.label',
      'content.collections.items.0.categoryId',
      'content.collections.items.0.title',
      'content.collections.title',
      'content.rows.0.title',
    ]);
    expect(Object.keys(problems).map(tabOfField)).not.toContain(null);
    expect(tabOfField('version')).toBeNull();
  });

  it('knows which tabs changed', () => {
    expect(changedTabs(draft(), draft())).toEqual([]);
    expect(changedTabs(draft(), draft({ rows: [], sections: moveItem(draft().sections, 0, 1) }))).toEqual(['rows', 'sections']);
  });

  it('moves, changes and removes entries without touching the original list', () => {
    const list = [{ id: 1 }, { id: 2 }, { id: 3 }];
    expect(moveItem(list, 0, 1).map((item) => item.id)).toEqual([2, 1, 3]);
    expect(moveItem(list, 0, -1)).toBe(list);
    expect(moveItem(list, 2, 1)).toBe(list);
    expect(replaceItem(list, 1, { title: 'x' })[1]).toEqual({ id: 2, title: 'x' });
    expect(removeItem(list, 1).map((item) => item.id)).toEqual([1, 3]);
    expect(list.map((item) => item.id)).toEqual([1, 2, 3]);
  });

  it('fills the title from the category, but keeps a title someone wrote', () => {
    expect(chooseCategory({ categoryId: '', title: '' }, 't', categories)).toEqual({ categoryId: 't', title: 'Toys' });
    expect(chooseCategory({ categoryId: 't', title: 'Toys' }, 's', categories)).toEqual({ categoryId: 's', title: 'Soft toys' });
    expect(chooseCategory({ categoryId: 't', title: 'For birthdays' }, 's', categories)).toEqual({ categoryId: 's' });
  });

  it('offers each category once and marks the switched-off ones', () => {
    expect(categoryOptions(categories, ['t'])).toEqual([
      { value: 's', label: 'Toys › Soft toys' },
      { value: 'o', label: 'Old stock (switched off)' },
    ]);
    expect(mainCategories(categories).map((category) => category.id)).toEqual(['t']);
  });
});
