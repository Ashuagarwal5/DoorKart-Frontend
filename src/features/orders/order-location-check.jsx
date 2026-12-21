'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Icon } from '@/components/ui/icons';
import { useToast } from '@/components/ui/toast';
import { recordLocationCheck } from '@/services/api/admin-api';

/**
 * An order whose area delivers only within a distance of the shop, placed without a map pin, waits here until
 * someone calls the customer and confirms the address. Until then it cannot be confirmed, given to a rider or paid
 * for (it can still be cancelled). Super admins, and staff allowed on the Staff page, record the check; it is saved
 * in the security activity.
 */
export function OrderLocationCheck({ order, onChanged }) {
  const toast = useToast();
  const [isOpen, setIsOpen] = useState(false);
  if (order.locationCheck?.status !== 'PENDING' || order.orderStatus === 'CANCELLED') return null;

  return (
    <Card title="Address check needed">
      <div className="flex gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-warning-soft text-warning">
          <Icon name="location" />
        </span>
        <div className="min-w-0 space-y-2 text-sm">
          <p className="text-fg">
            This area delivers only within a set distance of the shop, and the order came without a map pin. Call{' '}
            <strong>{order.customerName}</strong> on {order.customerPhone} to confirm where they are.
          </p>
          <p className="text-xs text-muted">Until the check is recorded the order cannot be confirmed, given to a rider or paid for.</p>
          <Button variant="primary" onClick={() => setIsOpen(true)} className="gap-2">
            <Icon name="check" className="h-4 w-4" /> Address checked by phone
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={isOpen}
        title="Record the address check?"
        confirmLabel="Record check"
        noteLabel="How was it confirmed? (required)"
        minNoteLength={5}
        onClose={() => setIsOpen(false)}
        onConfirm={async (note) => {
          await recordLocationCheck(order.id, note);
          toast.success('Address check recorded. The order can go ahead.');
          onChanged();
        }}>
        <p>
          Confirm only after speaking to the customer on the number on the order. Your name, the time and your note are
          saved with the order and in the security activity.
        </p>
      </ConfirmDialog>
    </Card>
  );
}
