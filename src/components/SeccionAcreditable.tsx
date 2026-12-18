import { useState } from 'react';
import { Tabla } from './Tabla.tsx';
import { moneda } from '../lib/formato.ts';
import { calcularAcreditable, rfcsPropios, rolPorDefecto, type EstadoPago, type Rol } from '../lib/acreditable.ts';
import type { CFDI, Columna, ValorCelda } from '../lib/types.ts';

/** Textos según se analicen facturas recibidas (gastos) o emitidas (ventas). */
const TEXTOS: Record<Rol, {
  verbo: string;
  contraparte: string;
  resultado: string;
  pendiente: string;
  retenido: string;
  ley: string;
}> = {
  receptor: {
    verbo: 'pagado',
    contraparte: 'Proveedor',
    resultado: 'IVA acreditable',
    pendiente: 'IVA de facturas PPD (no efectivamente pagado, se acredita con sus pagos)',
    retenido: 'IVA que tú retuviste (se acredita cuando lo enteras al SAT)',
    ley: 'El IVA de tus gastos solo se acredita cuando está efectivamente pagado (art. 5 LIVA).'
  },
  emisor: {
    verbo: 'cobrado',
    contraparte: 'Cliente',
    resultado: 'IVA trasladado cobrado',
    pendiente: 'IVA de facturas PPD (no efectivamente cobrado, se causa con sus pagos)',
    retenido: 'IVA que te retuvieron tus clientes (lo enteran ellos)',
    ley: 'El IVA de tus ventas se causa cuando se cobra efectivamente (art. 1-B LIVA).'
  }
};

function columnas(rol: Rol): Columna[] {
  return [
    { clave: 'fecha', titulo: 'Fecha' },
    { clave: 'origen', titulo: 'Origen' },
    { clave: 'metodoPago', titulo: 'Método de pago' },
    { clave: 'serieFolio', titulo: 'Serie-Folio' },
    { clave: 'contraparteRfc', titulo: 'RFC ' + TEXTOS[rol].contraparte.toLowerCase() },
    { clave: 'contraparteNombre', titulo: TEXTOS[rol].contraparte, largo: true },
    { clave: 'moneda', titulo: 'Moneda' },
    { clave: 'tipoCambio', titulo: 'Tipo de cambio', tipo: 'cantidad' },
    { clave: 'iva', titulo: 'IVA (moneda original)', tipo: 'moneda' },
    { clave: 'ivaMXN', titulo: 'IVA MXN', tipo: 'moneda' },
    { clave: 'ivaRetenidoMXN', titulo: 'IVA retenido MXN', tipo: 'moneda' },
    { clave: 'nota', titulo: 'Nota', largo: true },
    { clave: 'uuid', titulo: 'UUID', truncar: true }
  ];
}

function Cifra({ titulo, valor, signo, fuerte }: { titulo: string; valor: number; signo?: string; fuerte?: boolean }) {
  return (
    <div className={'rounded border px-4 py-3 ' + (fuerte ? 'border-green-600 bg-green-50' : 'border-gray-300 bg-white')}>
      <div className="text-xs text-gray-600">{titulo}</div>
      <div className={'text-lg tabular-nums ' + (fuerte ? 'font-bold text-green-800' : '')}>
        {signo ? <span className="mr-1 text-gray-500">{signo}</span> : null}
        {moneda(Math.abs(valor))}
      </div>
    </div>
  );
}

const claseBoton = (activo: boolean) =>
  'cursor-pointer border px-3 py-1.5 text-sm ' +
  (activo
    ? 'border-blue-700 bg-blue-700 text-white hover:bg-blue-800'
    : 'border-gray-400 bg-white text-gray-900 hover:border-blue-500 hover:bg-blue-100 hover:text-blue-900');

/**
 * IVA efectivamente pagado (facturas recibidas) o cobrado (facturas emitidas),
 * explicando de dónde sale cada número.
 */
export function SeccionAcreditable({ cfdis, rfcElegido, setRfcElegido, rolElegido, setRolElegido }: {
  cfdis: CFDI[];
  rfcElegido: string;
  setRfcElegido: (rfc: string) => void;
  rolElegido: Rol | '';
  setRolElegido: (rol: Rol) => void;
}) {
  const [estado, setEstado] = useState<EstadoPago>('pagado');
  const rfcs = rfcsPropios(cfdis);
  if (!rfcs.length) return null;

  const propio = rfcs.find((r) => r.rfc === rfcElegido) || rfcs[0];
  const rol: Rol = rolElegido || rolPorDefecto(propio);
  const t = TEXTOS[rol];
  const res = calcularAcreditable(cfdis, propio.rfc, rol);
  const renglones = res.renglones.filter((r) => r.estado === estado);
  const filas = renglones.map((r) => ({ ...r, fecha: r.fecha.split(' ')[0] })) as unknown as Record<string, ValorCelda>[];
  const suma = (clave: 'ivaMXN' | 'ivaRetenidoMXN') => renglones.reduce((s, r) => s + r[clave], 0);

  return (
    <div className="mb-12">
      <h2 className="mb-6 mt-12 border-b-[3px] border-gray-800 pb-2 text-2xl">IVA efectivamente pagado o cobrado</h2>

      <div className="mb-6 flex max-w-5xl flex-wrap items-center gap-3 rounded border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
        <label className="font-bold" htmlFor="rfc-propio">Tu RFC:</label>
        <select
          id="rfc-propio"
          className="rounded border border-gray-400 bg-white px-2 py-1"
          value={propio.rfc}
          onChange={(e) => setRfcElegido(e.target.value)}
        >
          {rfcs.map((r) => (
            <option key={r.rfc} value={r.rfc}>
              {r.rfc} {r.nombre ? '— ' + r.nombre : ''} ({r.recibidas} recibidas, {r.emitidas} emitidas)
            </option>
          ))}
        </select>
        <div className="inline-flex">
          <button type="button" className={claseBoton(rol === 'receptor') + ' rounded-l'} onClick={() => setRolElegido('receptor')}>
            Recibidas — IVA acreditable ({propio.recibidas})
          </button>
          <button type="button" className={claseBoton(rol === 'emisor') + ' rounded-r'} onClick={() => setRolElegido('emisor')}>
            Emitidas — IVA cobrado ({propio.emitidas})
          </button>
        </div>
      </div>

      <div className="mb-6 max-w-4xl space-y-2 text-sm text-gray-800">
        <p>
          {t.ley} Por eso no se suman las tres secciones (Ingreso, Pago y Egreso) tal cual:
        </p>
        <ul className="list-disc pl-6">
          <li><strong>Ingreso PUE:</strong> se suma el IVA de la factura, en el mes de la factura.</li>
          <li>
            <strong>Ingreso PPD:</strong> su IVA <strong>no</strong> se toma de la factura (sería contarlo dos veces).
            Aparece en <em>No efectivamente {t.verbo}</em>.
          </li>
          <li><strong>Pago (complementos):</strong> se suma el IVA de cada pago, en el mes de la fecha de pago.</li>
          <li><strong>Egreso (notas de crédito):</strong> su IVA se resta.</li>
        </ul>
        <p className="text-gray-600">
          Los importes en otra moneda se convierten a pesos con el tipo de cambio del comprobante o del pago. Este
          cálculo es una guía: confírmalo con tu contador.
        </p>
      </div>

      <div className="mb-6 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
        <Cifra titulo="IVA de Ingresos PUE" valor={res.ivaPUE} signo="+" />
        <Cifra titulo="IVA de complementos de Pago" valor={res.ivaPagos} signo="+" />
        <Cifra titulo="IVA de notas de crédito (Egreso)" valor={res.ivaEgresos} signo="−" />
        <Cifra titulo={t.resultado} valor={res.acreditable} signo="=" fuerte />
      </div>
      <p className="mb-6 max-w-4xl text-sm text-gray-600">
        {t.pendiente}: <strong>{moneda(res.ivaPPDPendiente)}</strong>
        {res.ivaRetenido ? (
          <>
            {' '}· {t.retenido}: <strong>{moneda(res.ivaRetenido)}</strong>
          </>
        ) : null}
      </p>

      <Tabla
        titulo={`${t.resultado} por mes (efectivamente ${t.verbo})`}
        columnas={[
          { clave: 'mes', titulo: 'Mes' },
          { clave: 'pue', titulo: '+ Ingresos PUE', tipo: 'moneda' },
          { clave: 'pagos', titulo: '+ Pagos', tipo: 'moneda' },
          { clave: 'egresos', titulo: '− Notas de crédito', tipo: 'moneda' },
          { clave: 'total', titulo: '= ' + t.resultado, tipo: 'moneda' }
        ]}
        filas={res.porMes as unknown as Record<string, ValorCelda>[]}
        filaTotales={{ mes: 'TOTAL', pue: res.ivaPUE, pagos: res.ivaPagos, egresos: res.ivaEgresos, total: res.acreditable }}
      />

      <div className="mb-3 inline-flex">
        <button type="button" className={claseBoton(estado === 'pagado') + ' rounded-l'} onClick={() => setEstado('pagado')}>
          Efectivamente {t.verbo}
        </button>
        <button type="button" className={claseBoton(estado === 'no-pagado') + ' rounded-r'} onClick={() => setEstado('no-pagado')}>
          No efectivamente {t.verbo}
        </button>
      </div>

      {filas.length ? (
        <Tabla
          titulo={
            estado === 'pagado'
              ? `Detalle del IVA efectivamente ${t.verbo}`
              : `Detalle del IVA no efectivamente ${t.verbo} (facturas PPD)`
          }
          columnas={columnas(rol)}
          filas={filas}
          filaTotales={{ fecha: 'TOTAL', ivaMXN: suma('ivaMXN'), ivaRetenidoMXN: suma('ivaRetenidoMXN') }}
        />
      ) : (
        <p className="mb-8 text-sm text-gray-500">No hay comprobantes en esta vista.</p>
      )}
    </div>
  );
}
