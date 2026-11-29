import React from 'react';
import { DialogView } from './common/Dialog';
import { useT } from '../i18n/LanguageContext';

export type ConfirmDialogType = 'danger' | 'warning' | 'info' | 'success';

export interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  description?: string;
  type?: ConfirmDialogType;
  icon?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  onConfirm: () => void | Promise<void>;
  onCancel?: () => void;
  loading?: boolean;
  dismissible?: boolean;
  children?: React.ReactNode;
}

/** Yes/no confirmation in the app's single dialog design (see common/Dialog). */
export function ConfirmDialog({
  visible,
  title,
  description,
  type = 'info',
  icon,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  loading = false,
  dismissible = true,
  children,
}: ConfirmDialogProps) {
  const { t } = useT();
  return (
    <DialogView
      visible={visible}
      tone={type}
      icon={icon}
      title={title}
      message={description}
      onDismiss={dismissible && onCancel ? onCancel : undefined}
      actions={[
        {
          label: confirmLabel || t('common.ok'),
          kind: type === 'danger' ? 'danger' : 'primary',
          onPress: () => {
            onConfirm();
          },
          loading,
        },
        ...(onCancel
          ? [
              {
                label: cancelLabel || t('common.cancel'),
                kind: 'secondary' as const,
                onPress: onCancel,
              },
            ]
          : []),
      ]}
    >
      {children}
    </DialogView>
  );
}

export default ConfirmDialog;
