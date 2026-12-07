import { FileSpreadsheet } from 'lucide-react'

// How a record was created. Bulk-imported records get a distinct badge (its
// own colour, unused by any status), with the upload's batch id on hover;
// single entries show nothing, so imported rows stand out.
export const ENTRY_SOURCE_LABEL = { bulk_import: 'Bulk imported', manual: 'Manual entry', online: 'Online booking' }

export function SourceBadge({ record }) {
  if (!record?.is_imported) return null
  const batch = record.import_batch
  return (
    <span className="a-badge pt-badge-import" title={batch ? `Added by Bulk Excel Import · batch ${batch}` : 'Added by Bulk Excel Import'}>
      <FileSpreadsheet size={11} aria-hidden="true" /> Bulk imported
    </span>
  )
}
