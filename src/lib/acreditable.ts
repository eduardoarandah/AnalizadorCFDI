/**
 * IVA efectivamente pagado o cobrado, desde el punto de vista de un RFC.
 *
 * Recibidas (tu RFC es el receptor): IVA acreditable (art. 5 LIVA).
 * Emitidas (tu RFC es el emisor): IVA trasladado efectivamente cobrado (art. 1-B LIVA).
 * En ambos casos:
 *   + IVA de facturas de Ingreso con MetodoPago PUE (una exhibición)
 *   + IVA de los complementos de Pago (lo liquidado de facturas PPD)
 *   − IVA de las notas de crédito (Egreso)
 * El IVA de las facturas PPD no se toma de la factura: cuenta con sus
 * complementos de pago, por eso aparece como "pendiente".
 */
import type { CFDI, Impuesto } from './types.ts';

export type EstadoPago = 'pagado' | 'no-pagado';
/** receptor: facturas recibidas (gastos); emisor: facturas emitidas (ventas) */
export type Rol = 'receptor' | 'emisor';

export interface RenglonIva {
  origen: string;
  estado: EstadoPago;
  /** +1 suma al acreditable, −1 lo resta */
  signo: 1 | -1;
  tipo: string;
  metodoPago: string;
  fecha: string;
  mes: string;
  serieFolio: string;
  /** proveedor en recibidas, cliente en emitidas */
  contraparteRfc: string;
  contraparteNombre: string;
  moneda: string;
  tipoCambio: number;
  /** IVA en la moneda del documento (o del pago) */
  iva: number;
  /** IVA en pesos, con signo (negativo en notas de crédito) */
  ivaMXN: number;
  ivaRetenidoMXN: number;
  uuid: string;
  archivo: string;
  nota: string;
}

export interface ResumenMes {
  mes: string;
  pue: number;
  pagos: number;
  egresos: number;
  total: number;
}

export interface ResultadoAcreditable {
  rfc: string;
  rol: Rol;
  renglones: RenglonIva[];
  ivaPUE: number;
  ivaPagos: number;
  ivaEgresos: number;
  acreditable: number;
  ivaPPDPendiente: number;
  ivaRetenido: number;
  porMes: ResumenMes[];
}

const IVA = '002';

function sumaIva(arr: Impuesto[]): number {
  return arr.filter((i) => i.impuesto === IVA).reduce((s, i) => s + i.importe, 0);
}

function tipoCambio(moneda: string, tc: string): number {
  if (!moneda || moneda === 'MXN' || moneda === 'XXX') return 1;
  return parseFloat(tc) || 1;
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface RfcPropio {
  rfc: string;
  nombre: string;
  recibidas: number;
  emitidas: number;
}

/**
 * RFC que aparecen como emisor o receptor, el más frecuente primero.
 * Tu propio RFC aparece en todos tus comprobantes, así que suele quedar primero.
 */
export function rfcsPropios(cfdis: CFDI[]): RfcPropio[] {
  const mapa: Record<string, RfcPropio> = {};
  const contar = (parte: Record<string, string>, campo: 'recibidas' | 'emitidas') => {
    const rfc = parte.Rfc || '(sin RFC)';
    if (!mapa[rfc]) mapa[rfc] = { rfc, nombre: parte.Nombre || '', recibidas: 0, emitidas: 0 };
    mapa[rfc][campo] += 1;
  };
  cfdis.forEach((c) => {
    if (c.tipo !== 'I' && c.tipo !== 'E' && c.tipo !== 'P') return;
    contar(c.receptor, 'recibidas');
    contar(c.emisor, 'emitidas');
  });
  return Object.values(mapa).sort((a, b) => b.recibidas + b.emitidas - (a.recibidas + a.emitidas));
}

/** Rol con más comprobantes para ese RFC (recibidas en caso de empate). */
export function rolPorDefecto(r: RfcPropio): Rol {
  return r.emitidas > r.recibidas ? 'emisor' : 'receptor';
}

/** Renglones de IVA de los CFDI recibidos o emitidos por el RFC indicado. */
export function calcularAcreditable(cfdis: CFDI[], rfc: string, rol: Rol): ResultadoAcreditable {
  const recibidos = cfdis.filter((c) => (c[rol].Rfc || '(sin RFC)') === rfc);
  const contraparte = rol === 'receptor' ? 'emisor' : 'receptor';

  // pagos cargados por factura, para avisar en las PPD
  const pagosPorFactura: Record<string, number> = {};
  recibidos.forEach((c) => {
    c.pagos?.pagos.forEach((p) => {
      p.doctos.forEach((d) => {
        const k = d.idDocumento.toUpperCase();
        pagosPorFactura[k] = (pagosPorFactura[k] || 0) + 1;
      });
    });
  });

  const renglones: RenglonIva[] = [];
  recibidos.forEach((c) => {
    const base = {
      tipo: c.tipo,
      metodoPago: c.metodoPago,
      serieFolio: [c.serie, c.folio].filter(Boolean).join('-'),
      contraparteRfc: c[contraparte].Rfc || '',
      contraparteNombre: c[contraparte].Nombre || '',
      uuid: c.uuid,
      archivo: c.archivo
    };

    if (c.tipo === 'P' && c.pagos) {
      c.pagos.pagos.forEach((p) => {
        const tc = tipoCambio(p.moneda, p.tipoCambio);
        const iva = sumaIva(p.traslados);
        const sinDesglose = !p.traslados.length && c.pagos!.version.startsWith('1');
        const fecha = (p.fechaPago || c.fecha).replace('T', ' ');
        renglones.push({
          ...base,
          origen: 'Pago (complemento)',
          estado: 'pagado',
          signo: 1,
          fecha,
          mes: fecha.slice(0, 7),
          moneda: p.moneda,
          tipoCambio: tc,
          iva,
          ivaMXN: redondear(iva * tc),
          ivaRetenidoMXN: redondear(sumaIva(p.retenciones) * tc),
          nota: sinDesglose
            ? 'Pagos 1.0 no desglosa el IVA: calcúlalo con la factura relacionada'
            : 'IVA de una factura PPD liquidado en esta fecha'
        });
      });
      return;
    }

    if (c.tipo !== 'I' && c.tipo !== 'E') return;

    const tc = tipoCambio(c.moneda, c.tipoCambio);
    const iva = sumaIva(c.impuestos.traslados);
    const ret = sumaIva(c.impuestos.retenciones);
    const comun = {
      ...base,
      fecha: c.fecha,
      mes: c.fecha.slice(0, 7),
      moneda: c.moneda,
      tipoCambio: tc,
      iva,
      ivaRetenidoMXN: redondear(ret * tc)
    };

    if (c.tipo === 'E') {
      renglones.push({
        ...comun,
        origen: 'Egreso (nota de crédito)',
        estado: 'pagado',
        signo: -1,
        ivaMXN: -redondear(iva * tc),
        ivaRetenidoMXN: -comun.ivaRetenidoMXN,
        nota: 'Nota de crédito: su IVA se resta'
      });
    } else if (c.metodoPago === 'PUE') {
      renglones.push({
        ...comun,
        origen: 'Ingreso PUE',
        estado: 'pagado',
        signo: 1,
        ivaMXN: redondear(iva * tc),
        nota: 'Pago en una sola exhibición'
      });
    } else {
      const n = pagosPorFactura[c.uuid.toUpperCase()] || 0;
      renglones.push({
        ...comun,
        origen: c.metodoPago === 'PPD' ? 'Ingreso PPD' : 'Ingreso sin MetodoPago',
        estado: 'no-pagado',
        signo: 1,
        ivaMXN: redondear(iva * tc),
        nota:
          (c.metodoPago === 'PPD'
            ? 'Cuenta con sus complementos de pago, no con la factura'
            : 'No trae MetodoPago: revisa si ya se liquidó') +
          (n ? ` (${n} pago${n === 1 ? '' : 's'} cargado${n === 1 ? '' : 's'})` : ' (sin pagos cargados)')
      });
    }
  });

  renglones.sort((a, b) => a.fecha.localeCompare(b.fecha));

  const pagados = renglones.filter((r) => r.estado === 'pagado');
  const sumar = (arr: RenglonIva[]) => redondear(arr.reduce((s, r) => s + r.ivaMXN, 0));
  const ivaPUE = sumar(pagados.filter((r) => r.origen === 'Ingreso PUE'));
  const ivaPagos = sumar(pagados.filter((r) => r.tipo === 'P'));
  const ivaEgresos = sumar(pagados.filter((r) => r.tipo === 'E'));

  const meses: Record<string, ResumenMes> = {};
  pagados.forEach((r) => {
    const m = (meses[r.mes] ||= { mes: r.mes, pue: 0, pagos: 0, egresos: 0, total: 0 });
    if (r.tipo === 'P') m.pagos += r.ivaMXN;
    else if (r.tipo === 'E') m.egresos += r.ivaMXN;
    else m.pue += r.ivaMXN;
    m.total += r.ivaMXN;
  });

  return {
    rfc,
    rol,
    renglones,
    ivaPUE,
    ivaPagos,
    ivaEgresos,
    acreditable: redondear(ivaPUE + ivaPagos + ivaEgresos),
    ivaPPDPendiente: sumar(renglones.filter((r) => r.estado === 'no-pagado')),
    ivaRetenido: redondear(pagados.reduce((s, r) => s + r.ivaRetenidoMXN, 0)),
    porMes: Object.values(meses)
      .sort((a, b) => a.mes.localeCompare(b.mes))
      .map((m) => ({
        mes: m.mes,
        pue: redondear(m.pue),
        pagos: redondear(m.pagos),
        egresos: redondear(m.egresos),
        total: redondear(m.total)
      }))
  };
}

/** Todos los datos en JSON compacto, para pegarlos en un chat de IA (Claude, ChatGPT). */
export function datosParaIA(cfdis: CFDI[], resultados: ResultadoAcreditable[]): string {
  const impuestosPorClave = (arr: Impuesto[]) => {
    const o: Record<string, number> = {};
    arr.forEach((i) => {
      const k = i.impuesto + (i.tasa ? '@' + i.tasa : '');
      o[k] = redondear((o[k] || 0) + i.importe);
    });
    return o;
  };

  const datos = {
    descripcion:
      'Datos extraídos de CFDI (facturas electrónicas del SAT, México) con Analizador CFDI. ' +
      'tipo: I=Ingreso (factura), E=Egreso (nota de crédito), P=Pago (complemento de pago), N=Nómina, T=Traslado. ' +
      'metodoPago: PUE=pago en una exhibición, PPD=parcialidades o diferido. ' +
      'Impuestos por clave "impuesto@tasa": 001=ISR, 002=IVA, 003=IEPS. Importes en la moneda del comprobante salvo los campos que terminan en MXN. ' +
      'ivaEfectivo: por cada RFC y rol. rol=receptor (facturas recibidas, gastos): IVA acreditable; ' +
      'rol=emisor (facturas emitidas, ventas): IVA trasladado efectivamente cobrado. ' +
      'En ambos: IVA de Ingreso PUE + IVA de complementos de Pago − IVA de Egresos (notas de crédito); ' +
      'el IVA de facturas PPD cuenta con sus pagos y aparece como pendiente.',
    ivaEfectivo: resultados.map((res) => ({
          rfc: res.rfc,
          rol: res.rol,
          ivaIngresosPUE_MXN: res.ivaPUE,
          ivaComplementosPago_MXN: res.ivaPagos,
          ivaNotasCredito_MXN: res.ivaEgresos,
          ivaEfectivo_MXN: res.acreditable,
          ivaRetenido_MXN: res.ivaRetenido,
          ivaFacturasPPD_pendiente_MXN: res.ivaPPDPendiente,
          porMes: res.porMes,
          renglones: res.renglones.map((r) => ({
            origen: r.origen,
            efectivamentePagado: r.estado === 'pagado',
            fecha: r.fecha,
            uuid: r.uuid,
            contraparteRfc: r.contraparteRfc,
            contraparte: r.contraparteNombre,
            moneda: r.moneda,
            tipoCambio: r.tipoCambio,
            iva: r.iva,
            ivaMXN: r.ivaMXN,
            ivaRetenidoMXN: r.ivaRetenidoMXN,
            nota: r.nota
          }))
        })),
    comprobantes: cfdis.map((c) => ({
      uuid: c.uuid,
      tipo: c.tipo,
      version: c.version,
      fecha: c.fecha,
      serieFolio: [c.serie, c.folio].filter(Boolean).join('-'),
      emisorRfc: c.emisor.Rfc || '',
      emisor: c.emisor.Nombre || '',
      receptorRfc: c.receptor.Rfc || '',
      receptor: c.receptor.Nombre || '',
      usoCFDI: c.receptor.UsoCFDI || '',
      metodoPago: c.metodoPago,
      formaPago: c.formaPago,
      moneda: c.moneda,
      tipoCambio: c.tipoCambio,
      subTotal: c.subTotal,
      descuento: c.descuento,
      total: c.total,
      traslados: impuestosPorClave(c.impuestos.traslados),
      retenciones: impuestosPorClave(c.impuestos.retenciones),
      conceptos: c.conceptos.map((co) => ({
        claveProdServ: co.claveProdServ,
        descripcion: co.descripcion,
        cantidad: co.cantidad,
        importe: co.importe,
        descuento: co.descuento
      })),
      pagos: c.pagos
        ? c.pagos.pagos.map((p) => ({
            fechaPago: p.fechaPago,
            formaDePagoP: p.formaDePagoP,
            moneda: p.moneda,
            tipoCambio: p.tipoCambio,
            monto: p.monto,
            traslados: impuestosPorClave(p.traslados),
            retenciones: impuestosPorClave(p.retenciones),
            doctos: p.doctos.map((d) => ({
              idDocumento: d.idDocumento,
              moneda: d.moneda,
              numParcialidad: d.numParcialidad,
              impSaldoAnt: d.impSaldoAnt,
              impPagado: d.impPagado,
              impSaldoInsoluto: d.impSaldoInsoluto
            }))
          }))
        : undefined
    }))
  };
  return JSON.stringify(datos);
}
