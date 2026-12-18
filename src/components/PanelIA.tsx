import { useState } from 'react';
import { copiarAlPortapapeles } from '../lib/formato.ts';
import { calcularAcreditable, datosParaIA, rfcsPropios, type ResultadoAcreditable } from '../lib/acreditable.ts';
import type { CFDI } from '../lib/types.ts';

/** Copia todos los datos en JSON para seguir calculando en un chat de IA. */
export function PanelIA({ cfdis, rfcElegido }: { cfdis: CFDI[]; rfcElegido: string }) {
  const [texto, setTexto] = useState('Copiar datos para ChatGPT / Claude');

  function copiar() {
    // se incluyen recibidas y emitidas del RFC elegido, si las hay
    const rfcs = rfcsPropios(cfdis);
    const propio = rfcs.find((r) => r.rfc === rfcElegido) || rfcs[0];
    const resultados: ResultadoAcreditable[] = [];
    if (propio?.recibidas) resultados.push(calcularAcreditable(cfdis, propio.rfc, 'receptor'));
    if (propio?.emitidas) resultados.push(calcularAcreditable(cfdis, propio.rfc, 'emisor'));
    copiarAlPortapapeles(datosParaIA(cfdis, resultados)).then(
      () => {
        setTexto('¡Copiado! Pégalo en el chat');
        setTimeout(() => setTexto('Copiar datos para ChatGPT / Claude'), 2500);
      },
      () => setTexto('No se pudo copiar')
    );
  }

  return (
    <div className="mb-12 max-w-4xl rounded border border-purple-300 bg-purple-50 p-5">
      <h3 className="mb-2 text-lg font-bold text-purple-900">¿Necesitas hacer más cálculos?</h3>
      <p className="mb-3 text-sm text-purple-900">
        Pica el botón para copiar todos los comprobantes cargados y el cálculo del IVA (acreditable de lo
        recibido y cobrado de lo emitido) en formato JSON. Pégalo en ChatGPT o Claude y pide lo que necesites,
        por ejemplo: <em>"agrupa por proveedor o cliente"</em>, <em>"¿qué facturas PPD siguen sin
        liquidarse?"</em> o <em>"calcula el IVA de marzo"</em>.
      </p>
      <p className="mb-4 text-xs text-purple-800">
        Los datos se copian a tu portapapeles; nada se envía a ningún lado hasta que tú los pegues. Incluyen
        RFC, nombres e importes: pégalos solo en servicios de tu confianza.
      </p>
      <button
        type="button"
        className="cursor-pointer rounded bg-purple-700 px-4 py-2 text-sm font-bold text-white hover:bg-purple-800"
        onClick={copiar}
      >
        {texto}
      </button>
    </div>
  );
}
