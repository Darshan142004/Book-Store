import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, History } from 'lucide-react';
import Button from '../../components/common/Button';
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
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loading, setLoading] = useState(true);
  const debouncedAction = useDebounce(actionSearch, 200);

  useEffect(() => {
    let active = true;
    auditAPI
      .list({
        entityType,
        action: debouncedAction,
        page,
        limit: 25,
      })
      .then(({ data }) => {
        if (!active) return;
        setLogs(data.logs || []);
        setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 });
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
  }, [entityType, debouncedAction, page, showToast]);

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
            onChange={(val) => {
              setActionSearch(val);
              setPage(1);
            }}
            placeholder="Filter by action name..."
          />
        </div>

        <select
          className="form-select"
          style={{ width: 'auto' }}
          value={entityType}
          onChange={(e) => {
            setEntityType(e.target.value);
            setPage(1);
          }}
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
                <th>Target</th>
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
                    {log.entityId && (
                      <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginTop: '0.15rem' }}>
                        #{String(log.entityId).slice(-6)}
                      </div>
                    )}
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

      {!loading && pagination.totalPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 'var(--space-3)',
            marginTop: 'var(--space-5)',
          }}
        >
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft size={16} />
            Previous
          </Button>
          <span style={{ fontSize: '0.875rem', color: 'var(--color-text-secondary)' }}>
            Page <strong>{pagination.page}</strong> of <strong>{pagination.totalPages}</strong>
          </span>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
            <ChevronRight size={16} />
          </Button>
        </div>
      )}
    </div>
  );
}
