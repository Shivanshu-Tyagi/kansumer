import React, { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from './ui/dialog';
import { Button } from './ui/button';
import { Textarea } from './ui/textarea';
import { Ban, RotateCcw, AlertTriangle } from 'lucide-react';

interface OrderActionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: (reason?: string) => void;
  type: 'cancel' | 'return';
  orderId: string;
}

export const OrderActionModal = ({ isOpen, onClose, onConfirm, type, orderId }: OrderActionModalProps) => {
  const [reason, setReason] = useState('');

  const isCancel = type === 'cancel';
  const title = isCancel ? 'Cancel this order?' : 'Request a return';
  const description = isCancel
    ? `This will cancel order #${orderId.slice(-8).toUpperCase()} and can't be undone.`
    : `Let us know why you're returning order #${orderId.slice(-8).toUpperCase()}. We'll use this to process your refund.`;

  const handleConfirm = () => {
    if (!isCancel && !reason.trim()) return;
    onConfirm(reason);
    setReason('');
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[425px] rounded-xl border-[var(--border)] shadow-2xl">
        <DialogHeader>
          <div className={`h-16 w-16 ${isCancel ? 'bg-red-50 text-red-500' : 'bg-amber-50 text-[var(--brass)]'} rounded-2xl flex items-center justify-center mb-4 transition-colors`}>
            {isCancel ? <Ban className="h-8 w-8" /> : <RotateCcw className="h-8 w-8" />}
          </div>
          <DialogTitle className="text-2xl font-bold text-[var(--foreground)] tracking-tight">{title}</DialogTitle>
          <DialogDescription className="text-[var(--muted-foreground)] font-medium pt-2">
            {description}
          </DialogDescription>
        </DialogHeader>

        {!isCancel && (
          <div className="py-4">
            <Textarea
              placeholder="Reason for return..."
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="min-h-[100px] rounded-xl border-[var(--border)] focus:ring-[var(--brass)]"
            />
          </div>
        )}

        <DialogFooter className="flex gap-3 sm:gap-0">
          <Button variant="ghost" onClick={onClose} className="rounded-xl font-bold h-12 px-6">
            Never mind
          </Button>
          <Button
            onClick={handleConfirm}
            className={`h-12 px-8 rounded-xl font-bold ${isCancel ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700 shadow-xl shadow-[var(--brass)]/20'}`}
          >
            {isCancel ? 'Cancel Order' : 'Submit Return'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
