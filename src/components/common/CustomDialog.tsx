import React from 'react';
import { DialogView, DialogTone } from './Dialog';
import { useT } from '../../i18n/LanguageContext';

export type DialogType = 'confirm' | 'success' | 'danger' | 'info' | 'warning';

export interface DialogButton {
  text: string;
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
  loading?: boolean;
}

export interface CustomDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  type?: DialogType;
  icon?: string;
  buttons?: DialogButton[];
  onClose?: () => void;
  children?: React.ReactNode;
}

/** Message/choice dialog in the app's single dialog design (see ./Dialog). */
export default function CustomDialog({
  visible,
  title,
  message,
  type = 'info',
  icon,
  buttons,
  onClose,
  children,
}: CustomDialogProps) {
  const { t } = useT();
  const list = buttons?.length
    ? buttons
    : [{ text: t('common.ok') } as DialogButton];
  // Main actions first, cancel last (stacked full-width buttons).
  const ordered = [
    ...list.filter(b => b.style !== 'cancel'),
    ...list.filter(b => b.style === 'cancel'),
  ];
  const tone: DialogTone = type === 'confirm' ? 'info' : type;

  return (
    <DialogView
      visible={visible}
      tone={tone}
      icon={icon || (type === 'confirm' ? 'help-circle-outline' : undefined)}
      title={title}
      message={message}
      onDismiss={onClose}
      actions={ordered.map(b => ({
        label: b.text,
        kind:
          b.style === 'destructive'
            ? 'danger'
            : b.style === 'cancel'
            ? 'secondary'
            : 'primary',
        loading: b.loading,
        // Same as before: a button without its own handler closes the dialog.
        onPress: b.onPress ?? onClose,
      }))}
    >
      {children}
    </DialogView>
  );
}
