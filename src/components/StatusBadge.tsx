import { getStatusLabel } from '../lib/format'

export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge badge-${status}`}>{getStatusLabel(status)}</span>
}
