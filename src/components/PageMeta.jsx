import { Helmet } from 'react-helmet-async';
import { useInRouterContext, useLocation } from 'react-router-dom';

const SITE_ORIGIN = 'https://swipe4gift.com';
const DEFAULT_OG_IMAGE = 'https://images.unsplash.com/photo-1544816155-12df9643f363?w=1200&q=80&auto=format&fit=crop';

/** @typedef {{ title?: string, description?: string, image?: string, canonical?: string, structuredData?: Record<string, any> | null }} PageMetaProps */

function RouterMetaHelmet(/** @type {PageMetaProps} */ props) {
  const { pathname } = useLocation();
  return <MetaHelmetContent {...props} pathname={pathname} />;
}

function MetaHelmetContent(/** @type {PageMetaProps & { pathname: string }} */ {
  title,
  description,
  image,
  canonical,
  structuredData,
  pathname,
}) {
  const appTitle = 'Swipe4Gift';
  const fullTitle = title && title !== appTitle ? `${title} | ${appTitle}` : appTitle;
  const resolvedDescription = description || 'Swipe4Gift — luxury handcrafted stationery, writing instruments, and corporate gifting.';
  const resolvedCanonical = canonical || `${SITE_ORIGIN}${pathname === '/' ? '' : pathname}`;
  const resolvedImage = image || DEFAULT_OG_IMAGE;

  return (
    <Helmet>
      <title>{fullTitle}</title>
      <meta name="description" content={resolvedDescription} />
      <link rel="canonical" href={resolvedCanonical} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={resolvedDescription} />
      <meta property="og:url" content={resolvedCanonical} />
      <meta property="og:image" content={resolvedImage} />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={resolvedDescription} />
      <meta name="twitter:image" content={resolvedImage} />
      {structuredData ? (
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      ) : null}
    </Helmet>
  );
}

export default function PageMeta(/** @type {PageMetaProps} */ props) {
  const inRouter = useInRouterContext();
  if (inRouter) {
    return <RouterMetaHelmet {...props} />;
  }
  const fallbackPath = typeof window !== 'undefined' ? window.location.pathname : '/';
  return <MetaHelmetContent {...props} pathname={fallbackPath} />;
}
