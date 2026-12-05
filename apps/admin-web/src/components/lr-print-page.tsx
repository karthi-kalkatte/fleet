'use client';

import { useParams } from 'next/navigation';
import { useResource } from '@/lib/api';
import { ErrorBanner, Skeleton } from '@/components/ui';
import LrDocument, { type LrTrip } from '@/components/lr-document';

export default function LrPrintPage({ basePath }: { basePath: 'trips' | 'vendor/trips' }) {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useResource<LrTrip>(`${basePath}/${id}`);

  if (loading && !data) return <Skeleton className="h-96 w-full" />;
  if (error) return <ErrorBanner message={error} onRetry={reload} />;
  if (!data) return null;

  return <LrDocument trip={data} />;
}
