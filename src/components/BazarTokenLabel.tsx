import { BazTokenIcon, BazrTokenIcon, CurrencyBadgeIcon } from './BazarVisualControls';

/** Currency names are never displayed as an unbranded, ambiguous amount. */
export function BazarTokenLabel({ code, size = 24 }: { code: string; size?: number }) {
  const unit = code.toUpperCase();
  return <span className={`bazar-money-label is-${unit.toLowerCase()}`}>
    {unit === 'BAZR' ? <BazrTokenIcon size={size}/> : unit === 'BAZ' ? <BazTokenIcon size={size}/> : <CurrencyBadgeIcon code={unit} size={size}/>}
    <span>{unit}</span>
  </span>;
}
