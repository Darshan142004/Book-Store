import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import SearchBar from '../../components/common/SearchBar';
import StatusBadge from '../../components/common/StatusBadge';
import { useDebounce } from '../../hooks/useDebounce';
import { useToast } from '../../hooks/useToast';
import { auditAPI } from '../../services/api';
import { formatDateTime } from '../../utils/formatters';

const ENTITY_TYPES = ['All', 'Book', 'Category', 'Inventory', 'Order', 'Payment', 'Return', 'Customer', 'User'];

export default function AuditLogs() {
  const { showToast } = useToast();
  const [logs, setLogs] = useState([]);
  const [entityType, setEntityType] = useState('All');
  const [actionSearch, setActionSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const debouncedAction = useDebounce(actionSearch, 200);

  useEffect(() => {
    let active = true;
    auditAPI
      .list({
        entityType,
        action: debouncedAction,
        limit: 50,
      })
      .then(({ data }) => {
        if (active) setLogs(data.logs || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load audit logs.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [entityType, debouncedAction, showToast]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Audit Logs</h1>
          <p className="page-subtitle">
            Traceability trail across book edits, stock movements, orders, payments, and user access changes.
          </p>
        </div>
      </div>

      <div className="toolbar-row">
        <div style={{ width: '100%', maxWidth: '300px' }}>
          <SearchBar
            value={actionSearch}
            onChange={setActionSearch}
            placeholder="Filter by action name..."
          />
        </div>

        <select
          className="form-select"
          style={{ width: 'auto' }}
          value={entityType}
          onChange={(e) => setEntityType(e.target.value)}
          aria-label="Filter by entity type"
        >
          {ENTITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type === 'All' ? 'All Entities' : type}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <Loader label="Loading audit trail..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit events found"
          description="Operational audit logs matching your filter will appear here."
        />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Entity</th>
                <th>Action</th>
                <th>Actor</th>
                <th>Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log._id}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDateTime(log.createdAt)}</td>
                  <td>
                    <StatusBadge label={log.entityType} />
                  </td>
                  <td>
                    <code style={{ fontSize: '0.8125rem' }}>{log.action}</code>
                  </td>
                  <td>
                    <div>{log.performedBy?.name || 'System'}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      {log.performedByRole}
                    </div>
                  </td>
                  <td>{log.details || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
