import type { ReactNode } from 'react';
import { Button } from './button.js';
import { Modal } from './modal.js';

export interface ConfirmDeleteModalProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void | Promise<void>;
  title?: string;
  subtitle?: string;
  description?: ReactNode;
  itemName?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  loading?: boolean;
}

export function ConfirmDeleteModal({
  open,
  onClose,
  onConfirm,
  title = 'Confirm Delete',
  subtitle = 'This action cannot be undone.',
  description,
  itemName,
  confirmLabel = 'Delete',
  cancelLabel = 'Cancel',
  loading = false,
}: ConfirmDeleteModalProps) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle={subtitle}>
      <div className="space-y-4">
        <div className="text-xs leading-relaxed text-[#475467] sm:text-sm">
          {description ?? (
            <p>
              Are you sure you want to permanently delete{' '}
              {itemName ? (
                <span className="font-semibold text-[#101828]">&ldquo;{itemName}&rdquo;</span>
              ) : (
                'this item'
              )}
              ?
            </p>
          )}
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel}
          </Button>
          <Button variant="danger" disabled={loading} onClick={() => void onConfirm()}>
            {loading ? 'Deleting...' : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
