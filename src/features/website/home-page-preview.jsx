'use client';

import { Icon } from '@/components/ui/icons';
import { mainCategories, SECTIONS } from '@/features/website/home-page-model';
import { resolveMediaUrl } from '@/services/api/config';
import { cn } from '@/utils/cn';
import { formatCurrency } from '@/utils/money';

/** The website's own colours, not the panel's: this is a picture of the website. */
const TINTS = ['bg-[#ffe2cc]', 'bg-[#dce9fd]', 'bg-[#ddf5ea]', 'bg-[#f3e5fb]', 'bg-[#fff6d6]', 'bg-[#fde4ec]'];
const tint = (index) => TINTS[index % TINTS.length];

const productPicture = (product) => product.images?.find((image) => image.mediaType !== 'VIDEO')?.url ?? null;

function Picture({ url, className, contain = false }) {
  if (!url) {
    return <span className={cn('flex items-center justify-center text-[#5b6475]', className)}><Icon name="image" className="h-5 w-5" /></span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={resolveMediaUrl(url)} alt="" loading="lazy" className={cn(contain ? 'object-contain mix-blend-multiply' : 'object-cover', className)} />;
}

const Heading = ({ title, text }) => (
  <div className="mb-2.5">
    <p className="text-[15px] font-bold leading-tight text-[#0b2147]">{title}</p>
    {text ? <p className="mt-0.5 text-[11px] text-[#5b6475]">{text}</p> : null}
  </div>
);

function ProductCards({ products, wide }) {
  return (
    <ul className={cn('grid gap-2', wide ? 'grid-cols-4' : 'grid-cols-2')}>
      {products.slice(0, wide ? 4 : 2).map((product, index) => (
        <li key={product.id} className="min-w-0 rounded-xl border border-[#e4e7ec] bg-white p-1.5">
          <Picture url={productPicture(product)} contain className={cn('aspect-square w-full rounded-lg p-1.5', tint(index))} />
          <p className="mt-1 truncate text-[11px] font-medium text-[#0b2147]">{product.name}</p>
          <p className="text-[11px] font-bold text-[#0b2147]">{formatCurrency(product.sellingPricePaise)}</p>
        </li>
      ))}
    </ul>
  );
}

function Banner({ banner, categories, productsOf, wide }) {
  const tiles = mainCategories(categories).slice(0, 3);
  const tilePicture = (category) => category.imageUrl || (productsOf[category.id]?.items ?? []).map(productPicture).find(Boolean) || null;
  return (
    <div className={cn('bg-[#0a4fc4] text-white', wide ? 'grid grid-cols-2 items-center gap-6 p-8' : 'space-y-4 p-4')}>
      <div className="min-w-0">
        <p className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-2.5 py-1 text-[10px]">Your local shop, online</p>
        <p className={cn('mt-3 break-words font-bold leading-tight tracking-tight', wide ? 'text-3xl' : 'text-2xl')}>{banner.heading || 'Your heading'}</p>
        {banner.text ? <p className="mt-2 break-words text-xs leading-relaxed text-white/85">{banner.text}</p> : null}
        <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold">
          <span className="rounded-full bg-[#ff6a13] px-4 py-2 text-[#0b2147]">{banner.primaryButton.label || 'Main button'}</span>
          {banner.secondaryButton ? <span className="rounded-full bg-white px-4 py-2 text-[#0a4fc4]">{banner.secondaryButton.label || 'Second button'}</span> : null}
        </div>
      </div>
      {banner.image ? (
        <Picture url={banner.image.url} className={cn('w-full rounded-xl', wide ? 'aspect-[4/3]' : 'aspect-[16/9]')} />
      ) : tiles.length > 0 ? (
        <ul className="grid grid-cols-3 gap-2">
          {tiles.map((category, index) => (
            <li key={category.id} className={cn('relative overflow-hidden rounded-xl', wide ? 'aspect-[3/4]' : 'aspect-[4/5]', tint(index))}>
              <Picture url={tilePicture(category)} contain className="h-full w-full p-2 pb-7" />
              <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-white px-1.5 py-0.5 text-center text-[10px] font-semibold text-[#0b2147]">{category.name}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** What each section looks like, or null when the website would leave it out. */
function renderSection(key, { content, categories, productsOf, featured, wide }) {
  const byId = new Map(categories.map((category) => [category.id, category]));
  switch (key) {
    case 'PROMISES':
      return (
        <ul className="grid grid-cols-3 gap-1.5 text-center text-[10px] font-semibold leading-tight text-[#0b2147]">
          {['Our own local shop', 'Cash on Delivery', 'Call or WhatsApp us'].map((label, index) => (
            <li key={label} className={cn('rounded-xl px-1.5 py-3', ['bg-[#eaf1fd]', 'bg-[#fff1e6]', 'bg-[#ddf5ea]'][index])}>{label}</li>
          ))}
        </ul>
      );
    case 'CATEGORIES':
      return (
        <>
          <Heading title="Shop by category" />
          <ul className={cn('grid gap-2', wide ? 'grid-cols-8' : 'grid-cols-4')}>
            {mainCategories(categories).slice(0, wide ? 8 : 4).map((category, index) => (
              <li key={category.id} className="min-w-0 text-center">
                <Picture url={category.imageUrl} contain className={cn('mx-auto aspect-square w-full max-w-16 rounded-full p-2.5', tint(index))} />
                <p className="mt-1 truncate text-[10px] font-semibold text-[#0b2147]">{category.name}</p>
              </li>
            ))}
          </ul>
        </>
      );
    case 'PICKS':
      return (
        <>
          <Heading title="Picked for you" />
          {featured.length > 0 ? <ProductCards products={featured} wide={wide} /> : <p className="text-[11px] text-[#5b6475]">Your new products and best offers show here.</p>}
        </>
      );
    case 'COLLECTIONS': {
      const items = content.collections.items.filter((item) => byId.get(item.categoryId)?.isActive);
      if (items.length === 0) return null;
      return (
        <>
          <Heading title={content.collections.title} text={content.collections.text} />
          <ul className={wide ? 'grid grid-cols-3 gap-2' : 'flex gap-2 overflow-x-auto pb-1'}>
            {items.map((item, index) => (
              <li key={item.categoryId} className={cn('min-w-0 overflow-hidden rounded-xl', tint(index * 3), !wide && 'w-[78%] shrink-0')}>
                <Picture url={item.imageUrl || byId.get(item.categoryId).imageUrl || (productsOf[item.categoryId]?.items ?? []).map(productPicture).find(Boolean)} className="aspect-[16/10] w-full" />
                <div className="bg-white/60 p-2.5">
                  <p className="text-xs font-bold text-[#0b2147]">{item.title || 'Title'}</p>
                  {item.text ? <p className="text-[11px] text-[#5b6475]">{item.text}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </>
      );
    }
    case 'ROWS': {
      // A row still loading its products counts as present, so the preview does not jump.
      const rows = content.rows.filter((row) => byId.get(row.categoryId)?.isActive && productsOf[row.categoryId]?.items.length !== 0);
      if (rows.length === 0) return null;
      return (
        <div className="space-y-4">
          {rows.map((row, index) => (
            <div key={row.categoryId} className={cn('rounded-xl p-3', tint(index))}>
              <Heading title={row.title || 'Title'} text={row.text} />
              <ProductCards products={productsOf[row.categoryId]?.items ?? []} wide={wide} />
            </div>
          ))}
        </div>
      );
    }
    case 'BUDGET':
      return (
        <>
          <Heading title="Shop by budget" />
          <ul className={cn('grid gap-2 text-sm font-bold text-[#0b2147]', wide ? 'grid-cols-4' : 'grid-cols-2')}>
            {['Under ₹99', 'Under ₹199', 'Under ₹299', 'Under ₹999'].map((label, index) => (
              <li key={label} className={cn('rounded-xl px-3 py-4', tint([0, 1, 2, 5][index]))}>{label}</li>
            ))}
          </ul>
        </>
      );
    case 'STORY':
      return (
        <div className="rounded-xl bg-[#0b2147] p-4 text-white">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-[#ff6a13]">Our story</p>
          <p className="mt-1 text-base font-bold">A real shop, now at your door.</p>
        </div>
      );
    case 'CONTACT':
      return <div className="rounded-xl bg-[#eaf1fd] p-4 text-sm font-bold text-[#0b2147]">Prefer to order by phone?</div>;
    default:
      return null;
  }
}

/**
 * A simplified picture of the website's home page with the unsaved changes in it. Nothing in it can be clicked,
 * and it is one image to a screen reader: the form beside it already says everything.
 */
export function HomePagePreview({ wide = false, ...props }) {
  const { content, categories, productsOf } = props;
  const shown = content.sections.filter((section) => section.visible && SECTIONS[section.key]);
  return (
    <div role="img" aria-label="Preview of the website home page" className="overflow-hidden bg-white">
      <Banner banner={content.banner} categories={categories} productsOf={productsOf} wide={wide} />
      <div className={cn('space-y-6', wide ? 'p-8' : 'p-4')}>
        {shown.map(({ key }) => {
          const section = renderSection(key, { ...props, wide });
          return section ? <div key={key} data-section={key}>{section}</div> : null;
        })}
      </div>
    </div>
  );
}
