import { useState } from 'react';
import { Tabla } from './Tabla.tsx';
import { moneda } from '../lib/formato.ts';
import { calcularAcreditable, rfcsReceptores, type EstadoPago } from '../lib/acreditable.ts';
import type { CFDI, Columna, ValorCelda } from '../lib/types.ts';

const COLUMNAS: Columna[] = [
  { clave: 'fecha', titulo: 'Fecha' },
  { clave: 'origen', titulo: 'Origen' },
  { clave: 'metodoPago', titulo: 'Método de pago' },
  { clave: 'serieFolio', titulo: 'Serie-Folio' },
  { clave: 'emisorRfc', titulo: 'RFC emisor' },
  { clave: 'emisorNombre', titulo: 'Emisor', largo: true },
  { clave: 'moneda', titulo: 'Moneda' },
  { clave: 'tipoCambio', titulo: 'Tipo de cambio', tipo: 'cantidad' },
  { clave: 'iva', titulo: 'IVA (moneda original)', tipo: 'moneda' },
  { clave: 'ivaMXN', titulo: 'IVA MXN', tipo: 'moneda' },
  { clave: 'ivaRetenidoMXN', titulo: 'IVA retenido MXN', tipo: 'moneda' },
  { clave: 'nota', titulo: 'Nota', largo: true },
  { clave: 'uuid', titulo: 'UUID', truncar: true }
];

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

/** IVA acreditable: de dónde sale cada número, separando lo efectivamente pagado. */
export function SeccionAcreditable({ cfdis, rfcElegido, setRfcElegido }: {
  cfdis: CFDI[];
  rfcElegido: string;
  setRfcElegido: (rfc: string) => void;
}) {
  const rfcs = rfcsReceptores(cfdis);
  const [estado, setEstado] = useState<EstadoPago>('pagado');
  if (!rfcs.length) return null;

  const rfc = rfcs.some((r) => r.rfc === rfcElegido) ? rfcElegido : rfcs[0].rfc;
  const res = calcularAcreditable(cfdis, rfc);
  const renglones = res.renglones.filter((r) => r.estado === estado);
  const filas = renglones.map((r) => ({ ...r, fecha: r.fecha.split(' ')[0] })) as unknown as Record<string, ValorCelda>[];
  const suma = (clave: 'ivaMXN' | 'ivaRetenidoMXN') => renglones.reduce((s, r) => s + r[clave], 0);

  const claseBoton = (activo: boolean) =>
    'px-3 py-1.5 text-sm border ' + (activo ? 'cursor-pointer border-blue-700 bg-blue-700 text-white hover:bg-blue-800' : 'cursor-pointer border-gray-400 bg-white text-gray-900 hover:border-blue-500 hover:bg-blue-100 hover:text-blue-900');

  return (
    <div className="mb-12">
      <h2 className="mb-6 mt-12 border-b-[3px] border-gray-800 pb-2 text-2xl">IVA acreditable</h2>

      <div className="mb-6 max-w-4xl space-y-2 text-sm text-gray-800">
        <p>
          El IVA solo se acredita cuando está <strong>efectivamente pagado</strong> (art. 5 LIVA). Por eso no se
          suman las tres secciones tal cual:
        </p>
        <ul className="list-disc pl-6">
          <li><strong>Ingreso PUE:</strong> se suma el IVA de la factura, en el mes de la factura.</li>
          <li>
            <strong>Ingreso PPD:</strong> su IVA <strong>no</strong> se toma de la factura (sería contarlo dos veces).
            Aparece en <em>No efectivamente pagado</em>.
          </li>
          <li><strong>Pago (complementos):</strong> se suma el IVA de cada pago, en el mes de la fecha de pago.</li>
          <li><strong>Egreso (notas de crédito):</strong> su IVA se resta.</li>
        </ul>
        <p className="text-gray-600">
          Los importes en otra moneda se convierten a pesos con el tipo de cambio del comprobante o del pago. Este
          cálculo es una guía: confirma con tu contador que cada gasto cumple los requisitos para acreditar
          (deducible, pagos mayores a $2,000 no en efectivo, etc.).
        </p>
      </div>

      {rfcs.length > 1 ? (
        <div className="mb-4 text-sm">
          <label className="mr-2 font-bold" htmlFor="rfc-receptor">RFC que recibe los gastos:</label>
          <select
            id="rfc-receptor"
            className="rounded border border-gray-400 px-2 py-1"
            value={rfc}
            onChange={(e) => setRfcElegido(e.target.value)}
          >
            {rfcs.map((r) => (
              <option key={r.rfc} value={r.rfc}>
                {r.rfc} {r.nombre ? '— ' + r.nombre : ''} ({r.cantidad})
              </option>
            ))}
          </select>
          <span className="ml-2 text-gray-500">Solo cuentan los comprobantes recibidos por este RFC.</span>
        </div>
      ) : (
        <p className="mb-4 text-sm text-gray-600">
          RFC receptor: <strong>{rfc}</strong> {rfcs[0].nombre ? '— ' + rfcs[0].nombre : ''}
        </p>
      )}

      <div className="mb-6 grid max-w-4xl grid-cols-2 gap-3 sm:grid-cols-4">
        <Cifra titulo="IVA de Ingresos PUE" valor={res.ivaPUE} signo="+" />
        <Cifra titulo="IVA de complementos de Pago" valor={res.ivaPagos} signo="+" />
        <Cifra titulo="IVA de notas de crédito (Egreso)" valor={res.ivaEgresos} signo="−" />
        <Cifra titulo="IVA acreditable" valor={res.acreditable} signo="=" fuerte />
      </div>
      <p className="mb-6 max-w-4xl text-sm text-gray-600">
        IVA de facturas PPD (no efectivamente pagado, se acredita con sus pagos): <strong>{moneda(res.ivaPPDPendiente)}</strong>
        {res.ivaRetenido ? (
          <>
            {' '}· IVA retenido por ti: <strong>{moneda(res.ivaRetenido)}</strong> (se acredita cuando lo enteras al SAT)
          </>
        ) : null}
      </p>

      <Tabla
        titulo="IVA acreditable por mes (efectivamente pagado)"
        columnas={[
          { clave: 'mes', titulo: 'Mes' },
          { clave: 'pue', titulo: '+ Ingresos PUE', tipo: 'moneda' },
          { clave: 'pagos', titulo: '+ Pagos', tipo: 'moneda' },
          { clave: 'egresos', titulo: '− Notas de crédito', tipo: 'moneda' },
          { clave: 'total', titulo: '= IVA acreditable', tipo: 'moneda' }
        ]}
        filas={res.porMes as unknown as Record<string, ValorCelda>[]}
        filaTotales={{ mes: 'TOTAL', pue: res.ivaPUE, pagos: res.ivaPagos, egresos: res.ivaEgresos, total: res.acreditable }}
      />

      <div className="mb-3 inline-flex">
        <button type="button" className={claseBoton(estado === 'pagado') + ' rounded-l'} onClick={() => setEstado('pagado')}>
          Efectivamente pagado
        </button>
        <button type="button" className={claseBoton(estado === 'no-pagado') + ' rounded-r'} onClick={() => setEstado('no-pagado')}>
          No efectivamente pagado
        </button>
      </div>

      {filas.length ? (
        <Tabla
          titulo={estado === 'pagado' ? 'Detalle del IVA efectivamente pagado' : 'Detalle del IVA no efectivamente pagado (facturas PPD)'}
          columnas={COLUMNAS}
          filas={filas}
          filaTotales={{ fecha: 'TOTAL', ivaMXN: suma('ivaMXN'), ivaRetenidoMXN: suma('ivaRetenidoMXN') }}
        />
      ) : (
        <p className="mb-8 text-sm text-gray-500">No hay comprobantes en esta vista.</p>
      )}
    </div>
  );
}
