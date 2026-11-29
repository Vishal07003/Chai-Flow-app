import React from 'react';
import ScreenHeader from './ScreenHeader';

interface HeaderProps {
  title?: string;
  subtitle?: string;
  showBack?: boolean;
  showNotification?: boolean;
  /** Kept for older screens; the logo-only header is no longer used. */
  showLogoOnly?: boolean;
}

/** Owner screens' header: the same ScreenHeader the whole app uses. */
export default function Header({
  title = '',
  subtitle,
  showBack = false,
  showNotification = true,
}: HeaderProps) {
  return (
    <ScreenHeader
      title={title}
      subtitle={subtitle}
      showBack={showBack}
      hideBell={!showNotification}
    />
  );
}
