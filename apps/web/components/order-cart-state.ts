export type CatalogCartItem = {
  id: string;
  entityId: string;
  name: string;
  kind: 'product' | 'service';
  unitPrice: { minorUnits: bigint; currency: 'USD' | 'ZWG' };
  quantity: number;
};
export function addCatalogItem(cart: readonly CatalogCartItem[], item: CatalogCartItem) {
  if (!cart.length) return [item];
  const first = cart[0];
  if (first.entityId !== item.entityId || first.unitPrice.currency !== item.unitPrice.currency || first.kind !== item.kind) {
    throw new Error('Cart items must share an entity, order type, and currency.');
  }
  if (item.kind === 'service') {
    throw new Error('A service booking cart can contain one service.');
  }
  const existing = cart.find((line) => line.id === item.id);
  if (!existing) return [...cart, item];
  return cart.map((line) => line.id === item.id ? { ...line, quantity: line.quantity + item.quantity } : line);
}
export function removeCatalogItem(cart: readonly CatalogCartItem[], id: string) {
  return cart.filter((item) => item.id !== id);
}
export function cartTotal(cart: readonly CatalogCartItem[]) {
  if (!cart.length) return undefined;
  return {
    minorUnits: cart.reduce((total, item) => total + item.unitPrice.minorUnits * BigInt(item.quantity), 0n),
    currency: cart[0].unitPrice.currency,
  };
}
