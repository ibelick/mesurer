import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { useClientPath } from "./use-client-path";
import { TOOLS, toolHref } from "./pages/tools/tools";

const loaders = {
  marketing: () => import("./pages/marketing/route"),
  changelog: () => import("./pages/changelog"),
  privacy: () => import("./pages/privacy"),
  terms: () => import("./pages/terms"),
  docs: () => import("./pages/docs"),
  tools: () => import("./pages/tools"),
  old: () => import("./pages/old"),
  "not-found": () => import("./pages/not-found"),
} as const;

type RouteId = keyof typeof loaders;
type PageComponent = ComponentType<{ path?: string }>;

const MarketingPage = lazy(loaders.marketing);
const ChangelogPage = lazy(loaders.changelog);
const PrivacyPage = lazy(loaders.privacy);
const TermsPage = lazy(loaders.terms);
const DocsPage = lazy(loaders.docs);
const ToolsPage = lazy(loaders.tools);
const OldPage = lazy(loaders.old);
const NotFoundPage = lazy(loaders["not-found"]);

const PAGES = new Set(["/", "/changelog", "/privacy", "/terms", "/docs", "/docs/props", "/docs/shortcuts", "/tools", "/old"]);

/** Whether the site has a page at this address. Any other one shows the not-found page. */
export const isPage = (path: string) => PAGES.has(path) || TOOLS.some((tool) => toolHref(tool.slug) === path);

const routeIdFor = (pathname: string): RouteId => {
  const path = pathname.replace(/\/+$/, "") || "/";
  if (!isPage(path)) return "not-found";
  if (path === "/changelog") return "changelog";
  if (path === "/privacy") return "privacy";
  if (path === "/terms") return "terms";
  if (path === "/docs" || path.startsWith("/docs/")) return "docs";
  if (path === "/tools" || path.startsWith("/tools/")) return "tools";
  if (path === "/old") return "old";
  return "marketing";
};

// The module for this address, resolved before paint. React.lazy still suspends for one turn
// after this, and that empty first paint does not match the saved page.
export function loadPage(pathname: string) {
  return loaders[routeIdFor(pathname)]().then((mod) => mod.default as PageComponent);
}

function RoutePrefetcher() {
  useEffect(() => {
    if (window.__MESURER_PRERENDER__) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    if (import.meta.env.DEV) {
      void Promise.all(Object.values(loaders).map((load) => load()));
      return;
    }
    const preloadOnIntent = (event: Event) => {
      const anchor = (event.target as Element | null)?.closest("a");
      if (!anchor || anchor.target === "_blank") return;
      const url = new URL(anchor.href, window.location.href);
      if (url.origin === window.location.origin) void loaders[routeIdFor(url.pathname)]();
    };
    document.addEventListener("pointerover", preloadOnIntent, { passive: true });
    document.addEventListener("focusin", preloadOnIntent);
    return () => {
      document.removeEventListener("pointerover", preloadOnIntent);
      document.removeEventListener("focusin", preloadOnIntent);
    };
  }, []);
  return null;
}

function Analytics() {
  useEffect(() => {
    if (window.__MESURER_PRERENDER__) return;
    const add = () => {
      if (document.querySelector('script[src="https://assets.onedollarstats.com/stonks.js"]')) return;
      const script = document.createElement("script");
      script.src = "https://assets.onedollarstats.com/stonks.js";
      script.defer = true;
      document.head.appendChild(script);
    };
    const options: AddEventListenerOptions = { once: true, passive: true };
    window.addEventListener("pointerdown", add, options);
    window.addEventListener("keydown", add, options);
    return () => {
      window.removeEventListener("pointerdown", add, options);
      window.removeEventListener("keydown", add, options);
    };
  }, []);
  return null;
}

export function App({ initialPage }: { initialPage: PageComponent }) {
  const path = useClientPath();
  const found = isPage(path);
  const canonical = `https://mesurer.dev${path === "/" ? "" : path}`;
  // The saved page has no Suspense markers. The first route is the component we already loaded.
  // A later client navigation still uses the lazy pages.
  const [startId] = useState(() => routeIdFor(window.location.pathname.replace(/\/+$/, "") || "/"));
  const Page = initialPage;
  const page = routeIdFor(path) === startId ? (
    startId === "tools" ? <Page path={path} /> : <Page />
  ) : (
    <Suspense fallback={null}>
      {!found ? (
        <NotFoundPage />
      ) : path === "/changelog" ? (
        <ChangelogPage />
      ) : path === "/privacy" ? (
        <PrivacyPage />
      ) : path === "/terms" ? (
        <TermsPage />
      ) : path === "/docs" || path.startsWith("/docs/") ? (
        <DocsPage />
      ) : path === "/tools" || path.startsWith("/tools/") ? (
        <ToolsPage path={path} />
      ) : path === "/old" ? (
        <OldPage />
      ) : (
        <MarketingPage />
      )}
    </Suspense>
  );

  return (
    <>
      {found ? (
        <>
          <link rel="canonical" href={canonical} />
          <meta property="og:url" content={canonical} />
        </>
      ) : null}
      <Analytics />
      <RoutePrefetcher />
      {page}
    </>
  );
}
