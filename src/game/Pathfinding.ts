import type { MapTemplateDef } from '../types';

export function buildAdjacency(template: MapTemplateDef): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  for (const node of template.nodes) {
    if (node.type !== 'tower_slot') {
      adj.set(node.id, []);
    }
  }
  for (const [a, b] of template.edges) {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  }
  return adj;
}

export function findShortestPath(
  template: MapTemplateDef,
  fromNodeId: string,
  toNodeId: string,
): string[] {
  if (fromNodeId === toNodeId) return [fromNodeId];

  const adj = buildAdjacency(template);
  const visited = new Set<string>([fromNodeId]);
  const parent = new Map<string, string>();
  const queue: string[] = [fromNodeId];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const neighbors = adj.get(cur) ?? [];
    for (const next of neighbors) {
      if (visited.has(next)) continue;
      visited.add(next);
      parent.set(next, cur);
      if (next === toNodeId) {
        const path: string[] = [toNodeId];
        let step: string | undefined = cur;
        while (step) {
          path.push(step);
          step = parent.get(step);
        }
        path.reverse();
        return path;
      }
      queue.push(next);
    }
  }

  return [fromNodeId];
}
