import { whatsappLink } from '../content';
export const isOfficialBazar = import.meta.env.VITE_BAZAR_OFFICIAL === '1';
export function bazarSupportLink(message: string) {
  return isOfficialBazar ? 'mailto:bazarmenu.oficial@gmail.com?subject='+encodeURIComponent('Soporte Bazar') : whatsappLink(message);
}
