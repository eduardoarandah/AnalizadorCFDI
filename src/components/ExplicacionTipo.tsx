import type { ReactNode } from 'react';

const EXPLICACIONES: Record<string, ReactNode> = {
  I: (
    <>
      <strong>Facturas.</strong> Si cargaste tus gastos (tú eres el receptor), son las facturas de tus
      proveedores: para ellos es un ingreso y para ti es el gasto. Si son <strong>PUE</strong> (pago en una
      sola exhibición) su IVA se considera pagado y es acreditable. Si son <strong>PPD</strong> (pago en
      parcialidades o diferido) su IVA <strong>no</strong> se toma de aquí: se acredita con los complementos de
      pago, conforme se pagan.
    </>
  ),
  P: (
    <>
      <strong>Complementos de pago (REP).</strong> El proveedor los emite cuando le pagas una factura PPD. El
      IVA de esta sección (ImpuestosP) es el IVA <strong>efectivamente pagado</strong> en cada pago y cuenta
      en el mes de la fecha de pago. El SubTotal y el Total de estos comprobantes siempre son cero.
    </>
  ),
  E: (
    <>
      <strong>Notas de crédito</strong> (devoluciones, descuentos o bonificaciones). Disminuyen el gasto y su
      IVA se <strong>resta</strong> del IVA acreditable.
    </>
  ),
  N: <><strong>Recibos de nómina.</strong> No llevan IVA.</>,
  T: <><strong>Traslado de mercancías.</strong> Amparan el transporte; no tienen importes ni IVA.</>
};

/** Explicación breve de qué es cada tipo de comprobante. */
export function ExplicacionTipo({ tipo }: { tipo: string }) {
  const texto = EXPLICACIONES[tipo];
  if (!texto) return null;
  return (
    <p className="mb-4 max-w-4xl rounded border-l-4 border-blue-400 bg-blue-50 px-4 py-2 text-sm text-blue-900">
      {texto}
    </p>
  );
}
