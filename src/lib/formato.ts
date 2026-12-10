/** Monto con el símbolo de la moneda del cliente en Softland (COR → C$, DOL → US$). */
export function dinero(n: number, moneda = 'COR') {
  const simbolo = moneda === 'DOL' ? 'US$' : 'C$';
  return `${simbolo} ${n.toLocaleString('es-NI', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}
