// Interruptor de moneda [ CUP ] [ USD ] [ MLC ]. Los precios se recalculan en el cliente al instante,
// sin ir al servidor. Si la tasa MLC no está configurada, el botón aparece deshabilitado.
import { availableCurrencies, type Currency } from '../lib/currency';

const ACCESSIBLE_NAME: Record<Currency, string> = {
  CUP: 'CUP (oficial)',
  USD: 'USD (referencia)',
  MLC: 'MLC (referencia)',
};

export function CurrencySwitch({
  value,
  onChange,
  mlcAvailable,
  label = 'Moneda de los precios',
}: {
  value: Currency;
  onChange: (c: Currency) => void;
  mlcAvailable: boolean;
  label?: string;
}) {
  const options = availableCurrencies({ usd: 0, mlc: mlcAvailable ? 0 : null });
  const all: Currency[] = ['CUP', 'USD', 'MLC'];
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {all.map((c) => {
        const enabled = options.includes(c);
        return (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={value === c}
            aria-label={ACCESSIBLE_NAME[c]}
            aria-disabled={!enabled || undefined}
            title={enabled ? undefined : 'Tasa MLC pendiente de configurar'}
            className={value === c ? 'seg__btn is-on' : 'seg__btn'}
            disabled={!enabled}
            onClick={() => enabled && onChange(c)}
          >
            {c}
          </button>
        );
      })}
    </div>
  );
}
