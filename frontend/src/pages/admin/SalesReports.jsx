import { useEffect, useState } from 'react';
import { AlertTriangle, Boxes, Download, Globe, IndianRupee, RotateCcw, ShoppingBag, Store } from 'lucide-react';
import Button from '../../components/common/Button';
import Loader from '../../components/common/Loader';
import StatusBadge from '../../components/common/StatusBadge';
import { useToast } from '../../hooks/useToast';
import { reportAPI } from '../../services/api';
import { formatINR } from '../../utils/formatters';

export default function SalesReports() {
  const { showToast } = useToast();
  const [period, setPeriod] = useState('daily');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [summary, setSummary] = useState(null);
  const [revenueSeries, setRevenueSeries] = useState([]);
  const [bestSellers, setBestSellers] = useState([]);
  const [lowStock, setLowStock] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const dateParams = {};
    if (startDate) dateParams.startDate = startDate;
    if (endDate) dateParams.endDate = endDate;

    Promise.all([
      reportAPI.summary(dateParams),
      reportAPI.revenue({ period, ...dateParams }),
      reportAPI.bestSellers({ limit: 10, ...dateParams }),
      reportAPI.lowStock(),
    ])
      .then(([sumRes, revRes, bestRes, lowRes]) => {
        if (!active) return;
        setSummary(sumRes.data.summary);
        setRevenueSeries(revRes.data.series || []);
        setBestSellers(bestRes.data.books || []);
        setLowStock(lowRes.data.books || []);
      })
      .catch(() => {
        if (active) showToast('Failed to load sales reports.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [period, startDate, endDate, showToast]);

  const handleExportCsv = () => {
    const headers = ['Period', 'Total Revenue (INR)', 'Online Revenue (INR)', 'POS Revenue (INR)', 'Order Count'];
    const rows = revenueSeries.map((r) => [
      r.period,
      r.totalRevenue.toFixed(2),
      r.onlineRevenue.toFixed(2),
      r.posRevenue.toFixed(2),
      r.orderCount,
    ]);
    const csv = [headers, ...rows].map((row) => row.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `bookstore-sales-${period}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <Loader label="Compiling sales analytics..." fullPage />;

  const maxRevenue = Math.max(1, ...revenueSeries.map((r) => r.totalRevenue));

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales Reports &amp; Analytics</h1>
          <p className="page-subtitle">
            Unified revenue tracking across Online orders and POS counter sales in INR (&#8377;).
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={handleExportCsv} disabled={revenueSeries.length === 0}>
          <Download size={15} />
          Export CSV
        </Button>
      </div>

      <div className="card card-padded toolbar-row" style={{ marginBottom: 'var(--space-5)' }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <label htmlFor="report-start" className="form-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>
              From:
            </label>
            <input
              id="report-start"
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <label htmlFor="report-end" className="form-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>
              To:
            </label>
            <input
              id="report-end"
              type="date"
              className="form-input"
              style={{ width: 'auto' }}
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </div>
          {(startDate || endDate) && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setStartDate('');
                setEndDate('');
              }}
            >
              <RotateCcw size={14} />
              Clear Dates
            </Button>
          )}
        </div>
        <div style={{ fontSize: '0.8125rem', color: 'var(--color-text-secondary)' }}>
          {startDate || endDate
            ? `Filtered ${startDate || 'start'} to ${endDate || 'today'}`
            : 'Showing all-time sales'}
        </div>
      </div>

      <section className="stats-grid">
        <div className="card stat-card">
          <div>
            <div className="stat-label">Total Sales</div>
            <div className="stat-value">{formatINR(summary?.totalSales || 0)}</div>
            <div className="stat-meta">{summary?.totalOrders || 0} active orders</div>
          </div>
          <div className="stat-icon-box is-success">
            <IndianRupee size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Online Sales</div>
            <div className="stat-value">{formatINR(summary?.onlineSales || 0)}</div>
            <div className="stat-meta">{summary?.onlineOrders || 0} online orders</div>
          </div>
          <div className="stat-icon-box">
            <Globe size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">POS Counter Sales</div>
            <div className="stat-value">{formatINR(summary?.posSales || 0)}</div>
            <div className="stat-meta">{summary?.posOrders || 0} walk-in orders</div>
          </div>
          <div className="stat-icon-box is-warning">
            <Store size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Cancelled Orders</div>
            <div className="stat-value">{summary?.cancelledOrders || 0}</div>
            <div className="stat-meta">Excluded from sales totals</div>
          </div>
          <div className="stat-icon-box">
            <ShoppingBag size={20} />
          </div>
        </div>

        <div className="card stat-card">
          <div>
            <div className="stat-label">Inventory Valuation</div>
            <div className="stat-value">{formatINR(summary?.inventoryValue || 0)}</div>
            <div className="stat-meta">
              {summary?.totalInventoryUnits || 0} units across {summary?.totalBooks || 0} titles
            </div>
          </div>
          <div className="stat-icon-box">
            <Boxes size={20} />
          </div>
        </div>
      </section>

      {/* Revenue Breakdown */}
      <section className="card card-padded" style={{ marginBottom: 'var(--space-6)' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 'var(--space-3)',
            marginBottom: 'var(--space-4)',
          }}
        >
          <h2 style={{ fontSize: '1.0625rem' }}>
            {period === 'monthly' ? 'Monthly Revenue' : 'Daily Revenue'} (Online vs POS)
          </h2>
          <div className="tabs-bar">
            <button
              type="button"
              className={`tab-btn ${period === 'daily' ? 'is-active' : ''}`}
              onClick={() => setPeriod('daily')}
            >
              Daily
            </button>
            <button
              type="button"
              className={`tab-btn ${period === 'monthly' ? 'is-active' : ''}`}
              onClick={() => setPeriod('monthly')}
            >
              Monthly
            </button>
          </div>
        </div>

        {revenueSeries.length === 0 ? (
          <p style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem' }}>
            No completed or active orders recorded yet.
          </p>
        ) : (
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Period</th>
                  <th>Orders</th>
                  <th>Online Sales</th>
                  <th>POS Sales</th>
                  <th>Total Revenue</th>
                  <th style={{ minWidth: '160px' }}>Share</th>
                </tr>
              </thead>
              <tbody>
                {revenueSeries.map((row) => {
                  const pct = Math.round((row.totalRevenue / maxRevenue) * 100);
                  return (
                    <tr key={row.period}>
                      <td style={{ fontWeight: 600 }}>{row.period}</td>
                      <td>
                        {row.orderCount} ({row.onlineCount} Online / {row.posCount} POS)
                      </td>
                      <td>{formatINR(row.onlineRevenue)}</td>
                      <td>{formatINR(row.posRevenue)}</td>
                      <td style={{ fontWeight: 700 }}>{formatINR(row.totalRevenue)}</td>
                      <td>
                        <div
                          style={{
                            width: '100%',
                            height: '8px',
                            backgroundColor: 'var(--color-surface-muted)',
                            borderRadius: 'var(--radius-full)',
                            overflow: 'hidden',
                          }}
                        >
                          <div
                            style={{
                              width: `${pct}%`,
                              height: '100%',
                              backgroundColor: 'var(--color-primary)',
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 'var(--space-5)' }}>
        <section className="card">
          <div style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--color-border)' }}>
            <h2 style={{ fontSize: '1rem' }}>Best-Selling Books</h2>
          </div>
          {bestSellers.length === 0 ? (
            <div style={{ padding: 'var(--space-5)', color: 'var(--color-text-muted)' }}>
              No sales recorded yet.
            </div>
          ) : (
            <div className="table-wrapper" style={{ border: 'none' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Book</th>
                    <th>Units Sold</th>
                    <th>Revenue</th>
                    <th>Stock Left</th>
                  </tr>
                </thead>
                <tbody>
                  {bestSellers.map((b) => (
                    <tr key={b.bookId}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{b.title}</div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>{b.author}</div>
                      </td>
                      <td>
                        <strong>{b.unitsSold}</strong>
                      </td>
                      <td style={{ fontWeight: 600 }}>{formatINR(b.grossRevenue)}</td>
                      <td>{b.currentStock}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div style={{ padding: 'var(--space-4) var(--space-5)', borderBottom: '1px solid var(--color-border)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <AlertTriangle size={17} color="var(--color-warning-text)" />
            <h2 style={{ fontSize: '1rem' }}>Low-Stock Books ({lowStock.length})</h2>
          </div>
          {lowStock.length === 0 ? (
            <div style={{ padding: 'var(--space-5)', color: 'var(--color-text-muted)' }}>
              No books are currently below threshold.
            </div>
          ) : (
            <div className="table-wrapper" style={{ border: 'none' }}>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Title</th>
                    <th>Category</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {lowStock.map((b) => (
                    <tr key={b._id}>
                      <td style={{ fontWeight: 600 }}>{b.title}</td>
                      <td>{b.categoryId?.name || '—'}</td>
                      <td>
                        <strong>{b.stockQuantity}</strong> / {b.lowStockThreshold}
                      </td>
                      <td>
                        <StatusBadge label={b.stockQuantity <= 0 ? 'Out of Stock' : 'Low Stock'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
