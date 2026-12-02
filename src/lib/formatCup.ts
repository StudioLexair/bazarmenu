// Formato de precios utilizado por el panel y el agente de Bazar.
const PRICE = (n: number) => `${n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')} CUP`;
export function formatCup(n: number): string { return PRICE(n); }
