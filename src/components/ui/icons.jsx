import { FaWhatsapp } from "react-icons/fa";
import {
  LuArrowLeft,
  LuArrowRight,
  LuBell,
  LuBoxes,
  LuCalendar,
  LuChartLine,
  LuCheck,
  LuChevronDown,
  LuChevronLeft,
  LuChevronRight,
  LuEye,
  LuEyeOff,
  LuFolder,
  LuGripVertical,
  LuImage,
  LuIndianRupee,
  LuInfo,
  LuLayoutDashboard,
  LuLightbulb,
  LuLink,
  LuListChecks,
  LuLogOut,
  LuMapPin,
  LuMenu,
  LuMinus,
  LuMonitor,
  LuPackage,
  LuPencil,
  LuPhone,
  LuPlus,
  LuPower,
  LuPrinter,
  LuRefreshCw,
  LuRocket,
  LuRuler,
  LuSearch,
  LuSettings,
  LuShieldCheck,
  LuSmartphone,
  LuStar,
  LuTag,
  LuTrash2,
  LuChartColumn,
  LuTrendingDown,
  LuTrendingUp,
  LuTriangleAlert,
  LuTruck,
  LuUndo2,
  LuUpload,
  LuUsers,
  LuVideo,
  LuX,
} from "react-icons/lu";

import { cn } from "@/utils/cn";

/**
 * Every icon in the panel comes from react-icons (Lucide outline set; the WhatsApp logo from
 * Font Awesome). The names are the panel's own, so a page asks for `customers` or `delivery`
 * and never cares which set it comes from. Swapping one is a one-line change here.
 */
const ICONS = {
  alert: LuTriangleAlert,
  arrowLeft: LuArrowLeft,
  arrowRight: LuArrowRight,
  bell: LuBell,
  bulb: LuLightbulb,
  calendar: LuCalendar,
  call: LuPhone,
  categories: LuTag,
  chart: LuChartLine,
  check: LuCheck,
  chevronDown: LuChevronDown,
  chevronLeft: LuChevronLeft,
  chevronRight: LuChevronRight,
  close: LuX,
  customers: LuUsers,
  dashboard: LuLayoutDashboard,
  delivery: LuTruck,
  edit: LuPencil,
  eye: LuEye,
  eyeOff: LuEyeOff,
  folder: LuFolder,
  grip: LuGripVertical,
  image: LuImage,
  info: LuInfo,
  inventory: LuBoxes,
  link: LuLink,
  location: LuMapPin,
  logout: LuLogOut,
  menu: LuMenu,
  minus: LuMinus,
  monitor: LuMonitor,
  orders: LuListChecks,
  phone: LuSmartphone,
  plus: LuPlus,
  power: LuPower,
  print: LuPrinter,
  products: LuPackage,
  refresh: LuRefreshCw,
  returns: LuUndo2,
  rocket: LuRocket,
  ruler: LuRuler,
  rupee: LuIndianRupee,
  search: LuSearch,
  settings: LuSettings,
  staff: LuShieldCheck,
  star: LuStar,
  trash: LuTrash2,
  insights: LuChartColumn,
  trendDown: LuTrendingDown,
  trendUp: LuTrendingUp,
  upload: LuUpload,
  video: LuVideo,
  whatsapp: FaWhatsapp,
};

/**
 * Drawn by hand, for an icon that react-icons does not have. Empty today: add the 24x24 path
 * here under a new name and `Icon` will use it.
 */
const CUSTOM_PATHS = {};

export function Icon({ name, className }) {
  const classes = cn("h-5 w-5 shrink-0", className);
  const Component = ICONS[name];
  if (Component) return <Component aria-hidden="true" className={classes} />;
  const path = CUSTOM_PATHS[name];
  if (!path) return null;
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={classes}
    >
      <path d={path} />
    </svg>
  );
}
