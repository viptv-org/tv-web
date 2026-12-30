type PaintNode = { parentNode?: PaintNode | null; children?: PaintNode[] };

function compareTo(node: PaintNode) {
  const path = new Map<PaintNode, { child?: PaintNode; index?: number }>();
  let child: PaintNode | undefined;
  for (let parent: PaintNode | null | undefined = node; parent; parent = parent.parentNode) {
    path.set(parent, { child });
    child = parent;
  }
  return (other: PaintNode) => {
    let branch: PaintNode | undefined;
    for (let parent: PaintNode | null | undefined = other; parent; parent = parent.parentNode) {
      const shared = path.get(parent);
      if (shared) {
        if (!branch) return other === node ? 0 : -1;
        if (!shared.child) return 1;
        const siblings = parent.children;
        if (!siblings) return 0;
        shared.index ??= siblings.indexOf(shared.child);
        return siblings.indexOf(branch) - shared.index;
      }
      branch = parent;
    }
    return 0;
  };
}

export function nativePaintInsertionIndex(members: { node: PaintNode }[], node: PaintNode): number {
  if (!members.length) return 0;
  const compare = compareTo(node);
  let index = 0;
  while (index < members.length && compare(members[index].node) <= 0) index++;
  return index;
}

export function nativePaintOrder(a: PaintNode, b: PaintNode): number {
  return compareTo(b)(a);
}
