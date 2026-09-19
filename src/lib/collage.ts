// Where each tile sits in the profile collage, on a six-column grid. Like the
// directory card: the first hero picture runs full width, the next two share
// a row, then everything else fills rows of three. A last row that would
// leave a hole is stretched instead: one tile left over runs full width, two
// share the row.
export type CollageSlot = { span: 2 | 3 | 6 };

export function collageSlots(total: number): CollageSlot[] {
  const slots: CollageSlot[] = [];
  for (let i = 0; i < total; i++) {
    if (i === 0) slots.push({ span: 6 });
    else if (i <= 2) slots.push(total === 2 ? { span: 6 } : { span: 3 });
    else {
      const rest = total - 3; // tiles after the hero rows
      const pos = i - 3;
      const lastRowStart = rest - (rest % 3 || 3);
      const left = rest % 3;
      if (pos >= lastRowStart && left === 1) slots.push({ span: 6 });
      else if (pos >= lastRowStart && left === 2) slots.push({ span: 3 });
      else slots.push({ span: 2 });
    }
  }
  return slots;
}
