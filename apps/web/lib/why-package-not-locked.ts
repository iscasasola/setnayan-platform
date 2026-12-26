/**
 * WHY A PACKAGE WAS NOT LOCKED — the answers of `book_package` about a supplier who is on the event already, in the
 * couple's words: what stands, and what to do about it. Any other answer is not about the supplier, and gives null.
 */
export function whyPackageNotLocked(status: string | null | undefined, shopName: string): string | null {
  switch (status) {
    case 'supplier_booked':
      return `${shopName} is already booked for this event. Cancel that booking first, then lock this package.`;
    case 'supplier_asked':
      return `You have already asked ${shopName}, and they have not answered yet. Wait for their answer, or withdraw the ask, then lock this package.`;
    case 'other_package_booked':
      return `${shopName} is already booked as part of another package. Release that package first, then lock this one.`;
    case 'other_package_asked':
      return `You have already asked ${shopName} for another package, and they have not answered yet. Wait for their answer, or withdraw the ask, then lock this package.`;
    case 'supplier_paid':
      return `A payment to ${shopName} is written down for this event. Take it out in Budget first, then lock this package.`;
    case 'category_taken':
      return 'You already have another supplier booked or asked for this. Take that one back first, then lock this package.';
    default:
      return null;
  }
}
