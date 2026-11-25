import { getGetYarnCatalogueQueryKey, useGetYarnCatalogue } from '@workspace/api-client-react';
import MatchingCenter from './MatchingCenter';

export default function CompanyMatchingCenter({ ownerId, onDirtyChange }: {
  ownerId: string; onDirtyChange: (dirty: boolean) => void;
}) {
  const catalogue = useGetYarnCatalogue({
    request: { headers: { 'X-Textile-Team': ownerId } },
    query: { queryKey: [...getGetYarnCatalogueQueryKey(), ownerId], refetchOnMount: 'always' },
  });
  if (!catalogue.data) return <section aria-label="Matching Center">
    <h1>Matching Center</h1>
    {catalogue.isError ? <div role="alert">
      <p>The company Yarn Library could not be loaded. Existing matching charts have not been changed.</p>
      <button type="button" className="btn" onClick={() => void catalogue.refetch()} disabled={catalogue.isFetching}>Try again</button>
    </div> : <p role="status">Loading company Yarn Library…</p>}
  </section>;
  return <>
    {catalogue.isError && <p role="status">The Yarn Library could not be refreshed. Showing its last loaded version.</p>}
    <MatchingCenter yarns={catalogue.data.yarns} onDirtyChange={onDirtyChange} />
  </>;
}
