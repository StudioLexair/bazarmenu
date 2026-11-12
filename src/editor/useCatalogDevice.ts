import { useEffect, useState } from 'react';

export type CatalogDevice = 'mobile' | 'tablet' | 'desktop';
const currentDevice = (): CatalogDevice => {
  if (typeof window === 'undefined') return 'desktop';
  if (window.matchMedia('(max-width: 599px)').matches) return 'mobile';
  if (window.matchMedia('(max-width: 899px)').matches) return 'tablet';
  return 'desktop';
};

/** Responde a cambios de orientación o de tamaño, sin deducir el dispositivo del navegador. */
export function useCatalogDevice(): CatalogDevice {
  const [device, setDevice] = useState<CatalogDevice>(currentDevice);
  useEffect(() => {
    const phone = window.matchMedia('(max-width: 599px)');
    const tablet = window.matchMedia('(max-width: 899px)');
    const update = () => setDevice(currentDevice());
    phone.addEventListener('change', update);
    tablet.addEventListener('change', update);
    return () => { phone.removeEventListener('change', update); tablet.removeEventListener('change', update); };
  }, []);
  return device;
}
