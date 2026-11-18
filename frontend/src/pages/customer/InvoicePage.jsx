import { useEffect, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Printer } from 'lucide-react';
import Button from '../../components/common/Button';
import EmptyState from '../../components/common/EmptyState';
import Loader from '../../components/common/Loader';
import InvoiceTemplate from '../../components/orders/InvoiceTemplate';
import { orderAPI } from '../../services/api';

export default function InvoicePage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();

  const [order, setOrder] = useState(null);
  const [storeConfig, setStoreConfig] = useState(null);
  const [loading, setLoading] = useState(true);

  const isOpsView = location.pathname.startsWith('/manage');
  const backUrl = isOpsView ? `/manage/orders` : `/customer/orders/${id}`;

  useEffect(() => {
    let active = true;
    orderAPI
      .getById(id)
      .then((res) => {
        if (!active) return;
        setOrder(res.data.order);
        setStoreConfig(res.data.storeConfig);
      })
      .catch(() => {
        if (active) setOrder(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  if (loading) return <Loader label="Loading invoice..." fullPage />;

  if (!order) {
    return (
      <EmptyState
        title="Invoice not available"
        description="This invoice could not be found or you do not have access."
        actionLabel="Go Back"
        onAction={() => navigate(backUrl)}
      />
    );
  }

  return (
    <div>
      <div className="page-header no-print">
        <Button variant="ghost" size="sm" onClick={() => navigate(backUrl)}>
          <ArrowLeft size={16} />
          Back
        </Button>
        <Button variant="primary" size="sm" onClick={() => window.print()}>
          <Printer size={16} />
          Print Invoice
        </Button>
      </div>

      <InvoiceTemplate order={order} storeConfig={storeConfig} />
    </div>
  );
}

