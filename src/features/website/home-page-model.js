import { orderCategories } from '@/features/categories/category-tree';

/** The same limits the server keeps (see the backend's home-page.schemas.ts). */
export const LIMITS = { heading: 80, bannerText: 240, button: 30, altText: 200, title: 60, text: 160, cardText: 120, collections: 6, rows: 4 };

/** The parts of the page below the banner, in plain words. */
export const SECTIONS = {
  PROMISES: { label: 'Shop promises', text: 'Our own local shop, Cash on Delivery, Call or WhatsApp.' },
  CATEGORIES: { label: 'Shop by category', text: 'Round pictures of your categories.' },
  PICKS: { label: 'Picked for you', text: 'Featured, new and best offer products. Mark a product as featured on its own page.' },
  COLLECTIONS: { label: 'Collections', text: 'The picture cards from the Collections tab.' },
  ROWS: { label: 'Product rows', text: 'The rows from the Product rows tab.' },
  BUDGET: { label: 'Shop by budget', text: 'Under ₹99, ₹199, ₹299 and ₹999.' },
  STORY: { label: 'Our story', text: 'A short note about the shop.' },
  CONTACT: { label: 'App or phone orders', text: 'The app link, or how to order by phone.' },
};

export const BUTTON_TARGETS = [
  { value: 'SHOP', label: 'All products' },
  { value: 'CATEGORIES', label: 'All categories' },
  { value: 'CATEGORY', label: 'One category…' },
  { value: 'ABOUT', label: 'About the shop' },
  { value: 'CONTACT', label: 'Contact page' },
];

export const TABS = [
  { id: 'banner', label: 'Main banner', icon: 'image' },
  { id: 'collections', label: 'Collections', icon: 'grid' },
  { id: 'rows', label: 'Product rows', icon: 'products' },
  { id: 'sections', label: 'Sections', icon: 'menu' },
];

/** Which tab a field belongs to: "content.rows.0.title" -> "rows". */
export const tabOfField = (field) => TABS.find((tab) => field.startsWith(`content.${tab.id}`))?.id ?? null;

/** Tabs whose content differs from what is saved. */
export const changedTabs = (saved, draft) => TABS.filter(({ id }) => JSON.stringify(saved[id]) !== JSON.stringify(draft[id])).map((tab) => tab.id);

/** Moves one entry up (-1) or down (+1); at either end nothing changes. */
export function moveItem(list, index, step) {
  const to = index + step;
  if (to < 0 || to >= list.length) return list;
  const next = [...list];
  [next[index], next[to]] = [next[to], next[index]];
  return next;
}

export const replaceItem = (list, index, change) => list.map((item, position) => (position === index ? { ...item, ...change } : item));
export const removeItem = (list, index) => list.filter((_, position) => position !== index);

/** Choosing a category also fills an empty title, or one that was only the previous category's name. */
export function chooseCategory(item, categoryId, categories) {
  const nameOf = (id) => categories.find((category) => category.id === id)?.name ?? '';
  const untouched = item.title.trim() === '' || item.title === nameOf(item.categoryId);
  return { categoryId, ...(untouched ? { title: nameOf(categoryId).slice(0, LIMITS.title) } : {}) };
}

/** Picker options: full paths, switched-off ones named as such, without those already used by other entries. */
export function categoryOptions(categories, takenIds = []) {
  const taken = new Set(takenIds);
  return orderCategories(categories)
    .filter(({ category }) => !taken.has(category.id))
    .map(({ category, label }) => ({ value: category.id, label: category.isActive ? label : `${label} (switched off)` }));
}

/** What is wrong with the draft, keyed the way the server names the fields. Empty when it can be saved. */
export function findProblems({ banner, collections, rows }) {
  const problems = {};
  const need = (field, value, message) => {
    if (value.trim() === '') problems[field] = message;
  };
  need('content.banner.heading', banner.heading, 'Enter the banner heading.');
  for (const key of ['primaryButton', 'secondaryButton']) {
    const button = banner[key];
    if (!button) continue;
    need(`content.banner.${key}.label`, button.label, 'Enter the words on the button.');
    if (button.target === 'CATEGORY' && !button.categoryId) problems[`content.banner.${key}.categoryId`] = 'Choose the category this button opens.';
  }
  need('content.collections.title', collections.title, 'Enter a title for this section.');
  const entries = (list, prefix) =>
    list.forEach((item, index) => {
      if (!item.categoryId) problems[`${prefix}.${index}.categoryId`] = 'Choose a category.';
      need(`${prefix}.${index}.title`, item.title, 'Enter a title.');
    });
  entries(collections.items, 'content.collections.items');
  entries(rows, 'content.rows');
  return problems;
}

/** The main categories customers see, in the shop's order: what the banner shows without a picture. */
export const mainCategories = (categories) => categories.filter((category) => category.isActive && category.parentId === null);
