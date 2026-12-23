/** Only sections the backend supports, grouped the way the sidebar shows them. */
export const NAV_GROUPS = [
  {
    label: "Catalog & Ops",
    items: [
      { href: "/", label: "Dashboard", icon: "dashboard" },
      { href: "/insights", label: "Insights", icon: "insights" },
      { href: "/orders", label: "Orders", icon: "orders" },
      { href: "/riders", label: "Riders", icon: "rider" },
      { href: "/cash", label: "Daily cash", icon: "wallet" },
      { href: "/products", label: "Products", icon: "products" },
      { href: "/categories", label: "Categories", icon: "categories" },
      { href: "/coupons", label: "Coupons", icon: "coupon" },
      { href: "/website", label: "Website home page", icon: "monitor" },
      { href: "/inventory", label: "Inventory", icon: "inventory" },
    ],
  },
  {
    label: "Store Relations",
    items: [
      { href: "/customers", label: "Customers", icon: "customers" },
      { href: "/reviews", label: "Reviews", icon: "star" },
      { href: "/returns", label: "Returns & refunds", icon: "returns" },
      { href: "/delivery-areas", label: "Delivery Areas", icon: "delivery" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/notifications", label: "Notifications", icon: "bell" },
      { href: "/staff", label: "Staff & Access", icon: "staff", superAdminOnly: true },
    ],
  },
];

/** Pinned to the bottom of the sidebar, beside Sign out; the breadcrumb still finds it. */
export const SETTINGS_ITEM = { href: "/settings", label: "Settings", icon: "settings" };

/** What a rider sees instead: their own work, and their profile. */
export const RIDER_NAV_GROUPS = [
  { label: "My work", items: [{ href: "/my-day", label: "My day", icon: "delivery" }] },
];

const SHOP_ROLES = ["SUPER_ADMIN", "ADMIN"];
export const isRider = (role) => role === "RIDER";

/** Where each role lands after signing in or when it opens a page that is not for it. */
export const homeFor = (role) => (isRider(role) ? "/my-day" : "/");

/**
 * Whether a role may open a page. Only hides and redirects: the server refuses the data itself (riders get 403
 * on every shop route, shop staff on the rider route).
 */
export function canOpen(role, pathname) {
  if (isRider(role)) return pathname === "/my-day" || pathname === "/profile";
  if (!SHOP_ROLES.includes(role)) return pathname === "/profile";
  return pathname !== "/my-day";
}

/** The sidebar groups for a role. */
export function navGroupsFor(role) {
  if (isRider(role)) return RIDER_NAV_GROUPS;
  return NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.superAdminOnly || role === "SUPER_ADMIN"),
  })).filter((group) => group.items.length > 0);
}

/** Whether `href` is the current section. The dashboard only matches exactly. */
export function isActiveRoute(pathname, href) {
  return href === "/"
    ? pathname === "/"
    : pathname === href || pathname.startsWith(`${href}/`);
}

/** The group and item for the current page, for the header breadcrumb. */
export function findCurrentNav(pathname) {
  for (const group of [...NAV_GROUPS, ...RIDER_NAV_GROUPS]) {
    const item = group.items.find((entry) => isActiveRoute(pathname, entry.href));
    if (item) return { group, item };
  }
  if (isActiveRoute(pathname, SETTINGS_ITEM.href)) return { group: { label: "Administration" }, item: SETTINGS_ITEM };
  return null;
}
