/** What the sale calculator begins with when it is opened from a book of value. It is handed over once and never kept. */
export interface SaleStart {
  bought?: number;
  improvements?: number;
  contributions?: number;
  loan?: number;
}
let waiting: SaleStart | undefined;
export const startSale = (start: SaleStart) => void (waiting = start);
export const saleStart = () => waiting ?? {};
export const saleStarted = () => void (waiting = undefined);
