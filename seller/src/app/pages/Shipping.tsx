import React from 'react';
import { useSelector } from 'react-redux';
import { RootState } from '../store';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { DataTable } from '../components/DataTable';
import { StatusBadge } from '../components/StatusBadge';
import { Package, Truck, MapPin, AlertTriangle } from 'lucide-react';

export function Shipping() {
  const { items: orders } = useSelector((state: RootState) => state.orders);

  const IN_FLIGHT = ['shipped', 'in_transit', 'out_for_delivery'];
  const ISSUE = ['failed_delivery', 'rto'];
  const shippedOrders = orders.filter(
    (order) => IN_FLIGHT.includes(order.status) || order.status === 'delivered' || ISSUE.includes(order.status)
  );

  const columns = [
    {
      key: 'orderNumber',
      label: 'Order Number',
      render: (_: any, row: any) => row.order?.orderNumber || 'N/A',
    },
    {
      key: 'customer',
      label: 'Customer',
      render: (_: any, row: any) => row.order?.userId?.name || 'Guest Customer',
    },
    {
      key: 'awb',
      label: 'AWB',
      render: (awb: string, row: any) => awb || row.trackingId || 'Not yet assigned',
    },
    {
      key: 'courierName',
      label: 'Courier',
      render: (courier: string) => courier || 'N/A',
    },
    {
      key: 'status',
      label: 'Shipping Status',
      render: (status: any) => <StatusBadge status={status} />,
    },
    {
      key: 'destination',
      label: 'Destination',
      render: (_: any, row: any) => {
        const addr = row.order?.shippingAddress;
        const text = addr ? `${addr.city}, ${addr.state} ${addr.zipCode}` : 'N/A';
        return (
          <div className="max-w-xs truncate" title={text}>
            {text}
          </div>
        );
      },
    },
    {
      key: 'updatedAt',
      label: 'Last Updated',
      render: (date: string) => new Date(date).toLocaleDateString(),
    },
  ];

  const stats = {
    inTransit: shippedOrders.filter((o) => IN_FLIGHT.includes(o.status)).length,
    delivered: shippedOrders.filter((o) => o.status === 'delivered').length,
    issues: shippedOrders.filter((o) => ISSUE.includes(o.status)).length,
    total: shippedOrders.length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-semibold mb-2">Shipping Management</h1>
        <p className="text-muted-foreground">Track and manage your shipments</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-[var(--info)]/10">
                <Package className="h-6 w-6 text-[var(--info)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Total Shipments</p>
                <p className="text-2xl font-semibold">{stats.total}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-[var(--accent-tint)]">
                <Truck className="h-6 w-6 text-[var(--accent)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">In Transit</p>
                <p className="text-2xl font-semibold">{stats.inTransit}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-[var(--success)]/10">
                <MapPin className="h-6 w-6 text-[var(--success)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Delivered</p>
                <p className="text-2xl font-semibold">{stats.delivered}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-lg bg-[var(--destructive)]/10">
                <AlertTriangle className="h-6 w-6 text-[var(--destructive)]" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Issues</p>
                <p className="text-2xl font-semibold">{stats.issues}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Shipment Tracking</CardTitle>
        </CardHeader>
        <CardContent>
          <DataTable data={shippedOrders} columns={columns} />
        </CardContent>
      </Card>
    </div>
  );
}
