import type { Metadata } from 'next';

export interface BuildMetadataInput {
  title: string;
  description: string;
  path?: string;
  image?: string;
}

// Stub — TV3 sẽ hoàn thiện Open Graph, canonical, twitter card
export function buildMetadata(input: BuildMetadataInput): Metadata {
  return {
    title: `${input.title} | ReLoop`,
    description: input.description,
    openGraph: {
      title: input.title,
      description: input.description,
      images: input.image ? [{ url: input.image }] : undefined,
      locale: 'vi_VN',
      type: 'website',
    },
  };
}

export function productJsonLd(listing: Record<string, unknown>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: listing.title ?? '',
  };
}

export function breadcrumbJsonLd(items: Array<{ name: string; url: string }>) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: item.name,
      item: item.url,
    })),
  };
}

