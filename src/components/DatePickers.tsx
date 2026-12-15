import { useRef, type Ref } from 'react';
import DatePicker from 'react-datepicker';
import { es } from 'date-fns/locale';
import { format } from 'date-fns';
import 'react-datepicker/dist/react-datepicker.css';

/*
 * Datepickers de la app (react-datepicker, el mismo de FleetFuel), con la marca y el modo oscuro.
 * Trabajan con fechas 'YYYY-MM-DD' (como la API) y abren el calendario en un portal para que
 * los modales con scroll no lo recorten. Estilos: .cc-dp en global.css.
 */

const PORTAL_ID = 'cc-datepicker-portal';

/** 'YYYY-MM-DD' → Date local (sin pasar por UTC). */
export const aFecha = (v: string): Date | null => (v ? new Date(`${v}T00:00:00`) : null);
export const aYmd = (d: Date) => format(d, 'yyyy-MM-dd');

interface FechaPickerProps {
  id: string;
  value: string;
  onChange: (ymd: string) => void;
  minDate?: string;
  maxDate?: string;
  placeholder?: string;
  className?: string;
  required?: boolean;
  /** Para pintar el rango entre dos pickers */
  rango?: { inicio: string; fin: string; rol: 'inicio' | 'fin' };
  ariaLabel?: string;
  /** Abre el calendario apenas se muestra el campo */
  abrir?: boolean;
  pickerRef?: Ref<DatePicker>;
  /** Formato visible (date-fns); además acepta escribir dd/mm/aaaa */
  formato?: string;
}

export function FechaPicker({ id, value, onChange, minDate, maxDate, placeholder = 'dd/mm/aaaa', className = '', required, rango, ariaLabel, abrir, pickerRef, formato }: FechaPickerProps) {
  return (
    <div className={`relative ${className}`}>
      <DatePicker
        ref={pickerRef}
        startOpen={abrir}
        id={id}
        selected={aFecha(value)}
        onChange={(d: Date | null) => { if (d) onChange(aYmd(d)); }}
        {...(rango ? {
          selectsStart: rango.rol === 'inicio',
          selectsEnd: rango.rol === 'fin',
          startDate: aFecha(rango.inicio) ?? undefined,
          endDate: aFecha(rango.fin) ?? undefined,
        } : {})}
        minDate={minDate ? aFecha(minDate) ?? undefined : undefined}
        maxDate={maxDate ? aFecha(maxDate) ?? undefined : undefined}
        locale={es}
        dateFormat={formato ? [formato, 'dd/MM/yyyy', 'd/M/yyyy'] : 'dd/MM/yyyy'}
        placeholderText={placeholder}
        className="input num pr-10 text-[15px]"
        wrapperClassName="w-full"
        calendarClassName="cc-dp"
        popperClassName="cc-dp-popper"
        popperPlacement="bottom-start"
        portalId={PORTAL_ID}
        showPopperArrow={false}
        required={required}
        ariaLabelledBy={ariaLabel ? undefined : `${id}-label`}
        autoComplete="off"
        {...(ariaLabel ? { 'aria-label': ariaLabel } : {})}
      />
      <svg className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-royal" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" strokeLinecap="round" />
      </svg>
    </div>
  );
}

interface RangoFechasProps {
  idPrefix: string;
  desde: string;
  hasta: string;
  onChange: (rango: { desde: string; hasta: string }) => void;
  labelDesde?: string;
  labelHasta?: string;
  /** Ancho de cada picker (clase Tailwind) */
  ancho?: string;
  /** Abre el calendario "Desde" apenas aparece */
  abrirAlMostrar?: boolean;
  /** Clases del contenedor de los dos pickers */
  className?: string;
  /** Formato visible (date-fns), p. ej. 'd MMM yyyy'; siempre acepta escribir dd/mm/aaaa */
  formato?: string;
}

/** Dos datepickers "Desde / Hasta": el final nunca queda antes del inicial. */
export function RangoFechas({ idPrefix, desde, hasta, onChange, labelDesde = 'Desde', labelHasta = 'Hasta', ancho = 'w-40', abrirAlMostrar, className = 'flex flex-wrap items-end gap-3', formato }: RangoFechasProps) {
  const hastaRef = useRef<DatePicker>(null);
  return (
    <div className={className}>
      <div className={ancho}>
        <label id={`${idPrefix}-desde-label`} htmlFor={`${idPrefix}-desde`} className="field-label">{labelDesde}</label>
        <FechaPicker
          id={`${idPrefix}-desde`}
          value={desde}
          onChange={(d) => {
            onChange({ desde: d, hasta: hasta && hasta < d ? d : hasta });
            // Como un selector de rango: elegido el inicio, sigue el final
            setTimeout(() => hastaRef.current?.setOpen(true), 0);
          }}
          rango={{ inicio: desde, fin: hasta, rol: 'inicio' }}
          abrir={abrirAlMostrar}
          formato={formato}
        />
      </div>
      <div className={ancho}>
        <label id={`${idPrefix}-hasta-label`} htmlFor={`${idPrefix}-hasta`} className="field-label">{labelHasta}</label>
        <FechaPicker
          id={`${idPrefix}-hasta`}
          value={hasta}
          onChange={(h) => onChange({ desde, hasta: h })}
          minDate={desde || undefined}
          rango={{ inicio: desde, fin: hasta, rol: 'fin' }}
          pickerRef={hastaRef}
          formato={formato}
        />
      </div>
    </div>
  );
}
