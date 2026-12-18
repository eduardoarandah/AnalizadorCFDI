import type { ReactNode } from 'react';

const EXPLICACIONES: Record<string, ReactNode> = {
  I: (
    <>
      <strong>Facturas.</strong> Para quien la emite es un ingreso (venta) y para quien la recibe es un gasto.
      Si es <strong>PUE</strong> (pago en una sola exhibición) su IVA se considera pagado —o cobrado, si tú la
      emitiste— en la fecha de la factura. Si es <strong>PPD</strong> (pago en parcialidades o diferido) su IVA
      <strong> no</strong> se toma de aquí: cuenta conforme se paga, con los complementos de pago.
    </>
  ),
  P: (
    <>
      <strong>Complementos de pago (REP).</strong> Los emite quien emitió una factura PPD cuando recibe un pago.
      El IVA de esta sección (ImpuestosP) es el IVA <strong>efectivamente pagado</strong> —o cobrado, si tú los
      emitiste— en cada pago, y cuenta en el mes de la fecha de pago. El SubTotal y el Total de estos
      comprobantes siempre son cero.
    </>
  ),
  E: (
    <>
      <strong>Notas de crédito</strong> (devoluciones, descuentos o bonificaciones). Disminuyen la factura
      original y su IVA se <strong>resta</strong>: del IVA acreditable si las recibiste, o del IVA trasladado si
      las emitiste.
    </>
  ),
  N: <><strong>Recibos de nómina.</strong> No llevan IVA.</>,
  T: <><strong>Traslado de mercancías.</strong> Amparan el transporte; no tienen importes ni IVA.</>
};

/** Explicación breve de qué es cada tipo de comprobante, válida para emitidos y recibidos. */
export function ExplicacionTipo({ tipo }: { tipo: string }) {
  const texto = EXPLICACIONES[tipo];
  if (!texto) return null;
  return (
    <p className="mb-4 max-w-4xl rounded border-l-4 border-blue-400 bg-blue-50 px-4 py-2 text-sm text-blue-900">
      {texto}
    </p>
  );
}
