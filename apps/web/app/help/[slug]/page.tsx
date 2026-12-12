import Link from 'next/link';
import { routes } from '@/lib/routes';
import { notFound } from 'next/navigation';
import { ChevronLeft } from 'lucide-react';
import { Logo } from '@/app/_components/logo';
import { BRAND_OG_IMAGES, BRAND_TWITTER_IMAGES } from '@/lib/brand-og';
import {
  findHelpArticle,
  HELP_PRERENDER_SLUGS,
  relatedHelpArticles,
  helpMetaDescription,
  HELP_NOT_IN_THE_APP,
} from '@/lib/help';
import { jsonLdText } from '@/lib/json-ld';

// Per-article help pages (SEO/GEO, 2026-06-13). Each of the 61 help articles
// gets its own indexable URL at /help/[slug] with Article + single-question
// FAQPage JSON-LD, so each high-intent informational Q can rank on its own
// (the /help hub still ships the full multi-question FAQPage). The article set
// is a fixed in-code constant, so we pre-render all slugs and 404 anything
// else at the routing layer (dynamicParams=false) — no DB, no soft-404, no
// loading boundary that would commit a 200 before notFound() runs.
//
// 🧱 Help split (2026-11-14): only the answers that existed before the split are built ahead
// (HELP_PRERENDER_SLUGS); an answer from a slot file renders on its first visit and is cached by `revalidate`.
// So dynamicParams is true — and an unknown slug still 404s: generateMetadata calls notFound() before anything
// streams, and there is no loading boundary above this page (lib/help-pages-built-ahead-stay-fixed.test.ts).
export const dynamicParams = true;
export const revalidate = 3600;

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL ?? 'https://www.setnayan.com'
).replace(/\/$/, '');

type Props = {
  params: Promise<{ slug: string }>;
};

// Article bodies are plain text. Newlines separate paragraphs / steps, and bare
// `https://…` URLs (e.g. the official DTI/BIR/SEC portals in the "how to get
// verified" guides) render as real, new-tab links instead of dead text. Older
// single-line articles render byte-identically (one paragraph, no links).
const HELP_URL_RE = /(https?:\/\/[^\s]+)/g;

function renderHelpBody(body: string) {
  const lines = body
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l.length > 0);
  return lines.map((line, lineIdx) => (
    <p
      key={lineIdx}
      className={`text-base leading-relaxed text-ink/75 sm:text-lg ${
        lineIdx === 0 ? 'mt-5' : 'mt-3'
      }`}
    >
      {line.split(HELP_URL_RE).map((part, i) =>
        /^https?:\/\//.test(part) ? (
          <a
            key={i}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="break-words text-terracotta underline underline-offset-4 hover:no-underline"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </p>
  ));
}

export function generateStaticParams(): Array<{ slug: string }> {
  return HELP_PRERENDER_SLUGS.map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const found = findHelpArticle(slug);
  if (!found) notFound();
  const { article, topic } = found;
  const description = helpMetaDescription(article.body);
  const canonicalUrl = `${SITE_URL}/help/${article.slug}`;
  return {
    title: article.title,
    description,
    alternates: { canonical: canonicalUrl },
    openGraph: {
      images: BRAND_OG_IMAGES,
      type: 'article',
      url: canonicalUrl,
      title: `${article.title} · Setnayan Help`,
      description,
      siteName: 'Setnayan',
      locale: 'en_PH',
    },
    twitter: {
      images: BRAND_TWITTER_IMAGES,
      card: 'summary',
      title: article.title,
      description,
    },
    other: { 'article:section': topic.label },
  };
}

export default async function HelpArticlePage({ params }: Props) {
  const { slug } = await params;
  const found = findHelpArticle(slug);
  if (!found) notFound();
  const { article, topic } = found;
  const related = relatedHelpArticles(slug);
  const notInApp = article.appBody === HELP_NOT_IN_THE_APP;

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Help & support',
        item: `${SITE_URL}/help`,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: topic.label,
        item: `${SITE_URL}${routes.help.topic(topic.key)}`,
      },
      {
        '@type': 'ListItem',
        position: 4,
        name: article.title,
        item: `${SITE_URL}/help/${article.slug}`,
      },
    ],
  };

  // Single-question FAQPage — the question IS the page. AI answer engines
  // extract the Q/A pair verbatim; a dedicated URL per question makes the
  // citation point at the exact answer rather than the 61-question hub.
  const faqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: article.title,
        acceptedAnswer: { '@type': 'Answer', text: article.body },
      },
    ],
  };

  const articleJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    articleBody: article.body,
    articleSection: topic.label,
    inLanguage: 'en-PH',
    url: `${SITE_URL}/help/${article.slug}`,
    isPartOf: { '@type': 'WebSite', '@id': `${SITE_URL}/#website` },
    publisher: { '@type': 'Organization', '@id': `${SITE_URL}/#organization` },
  };

  return (
    <main className="min-h-dvh bg-page">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdText(breadcrumbJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdText(faqJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdText(articleJsonLd) }}
      />

      <header className="border-b border-ink/5">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <Link href="/" className="-my-1.5 flex min-h-[44px] items-center text-ink">
            <Logo height={32} withWordmark title="Setnayan · Help" />
          </Link>
          <Link
            href={routes.help.topics()}
            className="hidden text-sm font-medium text-ink/70 underline-offset-4 hover:text-ink hover:underline sm:-my-3 sm:inline-flex sm:min-h-[44px] sm:items-center"
          >
            All help topics
          </Link>
        </div>
      </header>

      <article className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6 text-sm text-ink/50">
          <Link href="/" className="hover:text-ink hover:underline">
            Home
          </Link>
          <span className="mx-2">/</span>
          <Link href="/help" className="hover:text-ink hover:underline">
            Help
          </Link>
          {/* 🍎 A question the app does not include names nothing in the app — not its topic
              ("Papic — candid photos"), not its title — only the not-included sentence below. */}
          <span data-web-only={notInApp ? '' : undefined}>
            <span className="mx-2">/</span>
            <Link
              href={routes.help.topic(topic.key)}
              className="hover:text-ink hover:underline"
            >
              {topic.label}
            </Link>
          </span>
        </nav>

        <h1
          className="text-3xl font-semibold leading-tight tracking-tight text-ink sm:text-4xl"
          data-web-only={notInApp ? '' : undefined}
        >
          {article.title}
        </h1>
        {/*
          🍎 ONE URL, TWO READERS (Apple check 2026-10-19, rows #6 · #14). This
          page is prerendered, so it cannot ask the request whether it is in the
          iPhone app; where an answer has app wording it ships both, and the
          pre-paint `data-store-shell` mark shows exactly one (app/globals.css
          `data-web-only` / `data-app-only`). Held by
          lib/help-in-the-app-sells-nothing.test.ts.
        */}
        {article.appBody === undefined ? (
          renderHelpBody(article.body)
        ) : (
          <>
            <div data-web-only="">{renderHelpBody(article.body)}</div>
            <div data-app-only="">{renderHelpBody(article.appBody)}</div>
          </>
        )}

        {related.length > 0 ? (
          <section className="mt-12 border-t border-ink/10 pt-8" data-web-only={notInApp ? '' : undefined}>
            <h2 className="text-lg font-semibold text-ink">
              More in {topic.label}
            </h2>
            <ul className="mt-4 space-y-2">
              {related.map((a) => (
                // A question the app does not include is not offered in the app.
                <li key={a.slug} data-web-only={a.appBody === HELP_NOT_IN_THE_APP ? '' : undefined}>
                  <Link
                    href={`/help/${a.slug}`}
                    className="text-sm font-medium text-ink/75 underline-offset-4 hover:text-terracotta hover:underline"
                  >
                    {a.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link
            href={routes.help.topics()}
            className="sn-hit inline-flex items-center text-sm font-medium text-ink/70 underline-offset-4 hover:text-terracotta hover:underline"
          >
            <ChevronLeft aria-hidden className="mr-1 h-4 w-4" strokeWidth={1.75} />
            All help topics
          </Link>
          <Link
            href="/help#contact"
            className="sn-hit inline-flex items-center text-sm font-medium text-ink/70 underline-offset-4 hover:text-terracotta hover:underline"
          >
            Still stuck? Contact support →
          </Link>
        </div>
      </article>
    </main>
  );
}
