/** Formattazione del tempo trascorso, in italiano. */
export function formatYears(years: number): string {
  if (years < 1) return '0 anni';
  if (years < 1e6) {
    const r = years < 1000 ? Math.round(years) : Math.round(years / 100) * 100;
    return `${r.toLocaleString('it-IT')} anni`;
  }
  const m = years / 1e6;
  return `${m.toLocaleString('it-IT', { maximumFractionDigits: m < 10 ? 1 : 0 })} milioni di anni`;
}
