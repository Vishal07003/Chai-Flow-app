import { Linking } from 'react-native';

/** 10-digit Indian mobile from any formatting (+91 98765 43210, 098765..., etc). */
const digits = (phone: string) => phone.replace(/\D/g, '').slice(-10);

export const callPhone = (phone: string) =>
  Linking.openURL(`tel:${digits(phone)}`);

/** Opens WhatsApp chat with a prefilled message; falls back to SMS if WhatsApp is missing. */
export const openWhatsApp = (phone: string, text: string) => {
  const to = `91${digits(phone)}`;
  return Linking.openURL(
    `whatsapp://send?phone=${to}&text=${encodeURIComponent(text)}`,
  ).catch(() =>
    Linking.openURL(`sms:${digits(phone)}?body=${encodeURIComponent(text)}`),
  );
};
