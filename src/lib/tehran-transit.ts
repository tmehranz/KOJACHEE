type TransitCoordinate = { lat: number; lon: number; label?: string };
type BusStation = {
  name?: string; latitude?: string | number; longitude?: string | number;
  relations?: Array<{ station: string; line: number; is_forward?: boolean }>;
};
type MetroStation = {
  name?: string; translations?: { fa?: string }; latitude?: number; longitude?: number;
  lines?: number[]; relations?: string[];
};
type TransitNode = { id: string; name: string; lat: number; lon: number; mode: "bus" | "metro"; lines: string[] };
type TransitEdge = { to: string; mode: "bus" | "metro" | "walk"; line: string; distance: number; duration: number };
type TransitState = { nodeId: string; mode: "walk" | "bus" | "metro"; line: string };
type TransitRoute = {
  coordinates: [number, number][];
  distance: number;
  time: number;
  steps: string[];
  maneuvers: Array<{ lat: number; lon: number; instruction: string }>;
  transitSummary: string;
  stops: Array<{ id: string; name: string; lat: number; lon: number; mode: "bus" | "metro"; line: string }>;
};

const TEHRAN_BOUNDS = { minLat: 35.15, maxLat: 36.12, minLon: 50.9, maxLon: 52.05 };
let transitNetworkPromise: Promise<{ nodes: Map<string, TransitNode>; edges: Map<string, TransitEdge[]> }> | null = null;

function isInsideTehran(point: TransitCoordinate) {
  return point.lat >= TEHRAN_BOUNDS.minLat && point.lat <= TEHRAN_BOUNDS.maxLat &&
    point.lon >= TEHRAN_BOUNDS.minLon && point.lon <= TEHRAN_BOUNDS.maxLon;
}
function distanceBetween(a: TransitCoordinate, b: TransitCoordinate) {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const lat1 = a.lat * rad;
  const lat2 = b.lat * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 6371000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}
function addEdge(edges: Map<string, TransitEdge[]>, from: string, edge: TransitEdge) {
  const list = edges.get(from) || [];
  if (!list.some(item => item.to === edge.to && item.mode === edge.mode && item.line === edge.line)) list.push(edge);
  edges.set(from, list);
}
async function loadTransitNetwork() {
  if (transitNetworkPromise) return transitNetworkPromise;
  transitNetworkPromise = (async () => {
    const base = import.meta.env.BASE_URL || "/";
    const [busResponse, metroResponse] = await Promise.all([
      fetch(base + "data/transit/tehran-bus-stations.json"),
      fetch(base + "data/transit/tehran-metro-stations.json"),
    ]);
    if (!busResponse.ok || !metroResponse.ok) throw new Error("داده شبکه اتوبوس و متروی تهران بارگذاری نشد.");
    const bus = await busResponse.json() as Record<string, BusStation>;
    const metro = await metroResponse.json() as Record<string, MetroStation>;
    const nodes = new Map<string, TransitNode>();
    const edges = new Map<string, TransitEdge[]>();

    for (const [id, station] of Object.entries(bus)) {
      const lat = Number(station.latitude), lon = Number(station.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      nodes.set("bus:" + id, { id: "bus:" + id, name: station.name || "ایستگاه اتوبوس", lat, lon, mode: "bus", lines: [...new Set((station.relations || []).map(item => String(item.line)))] });
    }
    for (const [id, station] of Object.entries(metro)) {
      const lat = Number(station.latitude), lon = Number(station.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      nodes.set("metro:" + id, { id: "metro:" + id, name: station.translations?.fa || station.name || id, lat, lon, mode: "metro", lines: (station.lines || []).map(String) });
    }

    for (const [id, station] of Object.entries(bus)) {
      const from = "bus:" + id;
      const source = nodes.get(from);
      if (!source) continue;
      for (const relation of station.relations || []) {
        const to = "bus:" + String(relation.station);
        const target = nodes.get(to);
        if (!target) continue;
        const distance = distanceBetween(source, target);
        if (distance > 12000 || distance < 1) continue;
        addEdge(edges, from, { to, mode: "bus", line: String(relation.line), distance, duration: distance / 4.5 + 25 });
      }
    }

    for (const [id, station] of Object.entries(metro)) {
      const from = "metro:" + id;
      const source = nodes.get(from);
      if (!source) continue;
      for (const relation of station.relations || []) {
        const to = "metro:" + relation;
        const target = nodes.get(to);
        if (!target) continue;
        const sharedLine = source.lines.find(line => target.lines.includes(line)) || source.lines[0] || target.lines[0] || "نامشخص";
        const distance = distanceBetween(source, target);
        if (distance > 12000 || distance < 1) continue;
        addEdge(edges, from, { to, mode: "metro", line: String(sharedLine), distance, duration: distance / 8.3 + 25 });
      }
    }

    // Walking transfers between nearby bus and metro stations.
    const busNodes = [...nodes.values()].filter(node => node.mode === "bus");
    const metroNodes = [...nodes.values()].filter(node => node.mode === "metro");
    for (const busNode of busNodes) {
      for (const metroNode of metroNodes) {
        const distance = distanceBetween(busNode, metroNode);
        if (distance <= 350) {
          const duration = distance / 1.25;
          addEdge(edges, busNode.id, { to: metroNode.id, mode: "walk", line: "", distance, duration });
          addEdge(edges, metroNode.id, { to: busNode.id, mode: "walk", line: "", distance, duration });
        }
      }
    }
    return { nodes, edges };
  })().catch(error => {
    transitNetworkPromise = null;
    throw error;
  });
  return transitNetworkPromise;
}

class MinHeap {
  private items: Array<{ key: string; priority: number }> = [];
  push(item: { key: string; priority: number }) {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].priority <= item.priority) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }
  pop() {
    if (!this.items.length) return undefined;
    const root = this.items[0];
    const last = this.items.pop()!;
    if (this.items.length) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1, right = left + 1;
        if (left >= this.items.length) break;
        const child = right < this.items.length && this.items[right].priority < this.items[left].priority ? right : left;
        if (this.items[child].priority >= last.priority) break;
        this.items[index] = this.items[child];
        index = child;
      }
      this.items[index] = last;
    }
    return root;
  }
  get size() { return this.items.length; }
}

export async function planTehranTransitRoute(origin: TransitCoordinate, destination: TransitCoordinate): Promise<TransitRoute> {
  if (!isInsideTehran(origin) || !isInsideTehran(destination)) {
    throw new Error("مسیریابی حمل‌ونقل عمومی در نسخه فعلی فقط برای محدوده تهران فعال است.");
  }
  const network = await loadTransitNetwork();
  const allNodes = [...network.nodes.values()];
  if (!allNodes.length) throw new Error("شبکه حمل‌ونقل عمومی تهران خالی است.");

  const nearest = (point: TransitCoordinate) => allNodes
    .map(node => ({ node, distance: distanceBetween(point, node) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, 10);
  const starts = nearest(origin), ends = nearest(destination);
  const endDistances = new Map(ends.map(item => [item.node.id, item.distance]));
  const distances = new Map<string, number>();
  const states = new Map<string, TransitState>();
  const previous = new Map<string, { key: string; edge: TransitEdge }>();
  const heap = new MinHeap();

  const stateKey = (state: TransitState) => state.nodeId + "|" + state.mode + "|" + state.line;
  for (const start of starts) {
    const state: TransitState = { nodeId: start.node.id, mode: "walk", line: "" };
    const key = stateKey(state);
    const cost = start.distance / 1.25;
    if (cost < (distances.get(key) ?? Infinity)) {
      distances.set(key, cost); states.set(key, state); heap.push({ key, priority: cost });
    }
  }

  let bestKey = "", bestTotal = Infinity;
  while (heap.size) {
    const current = heap.pop()!;
    if (current.priority !== distances.get(current.key)) continue;
    if (current.priority >= bestTotal) break;
    const state = states.get(current.key)!;
    const endWalk = endDistances.get(state.nodeId);
    if (endWalk !== undefined) {
      const total = current.priority + endWalk / 1.25;
      if (total < bestTotal) { bestTotal = total; bestKey = current.key; }
    }
    for (const edge of network.edges.get(state.nodeId) || []) {
      const penalty = edge.mode === "walk" ? 0 : (state.mode === edge.mode && state.line === edge.line ? 0 : 240);
      const nextState: TransitState = { nodeId: edge.to, mode: edge.mode, line: edge.line };
      const nextKey = stateKey(nextState);
      const nextCost = current.priority + edge.duration + penalty;
      if (nextCost < (distances.get(nextKey) ?? Infinity)) {
        distances.set(nextKey, nextCost);
        states.set(nextKey, nextState);
        previous.set(nextKey, { key: current.key, edge });
        heap.push({ key: nextKey, priority: nextCost });
      }
    }
  }
  if (!bestKey) throw new Error("برای این مبدأ و مقصد مسیر اتوبوس یا متروی قابل‌محاسبه پیدا نشد.");

  const pathStates: TransitState[] = [];
  const pathEdges: TransitEdge[] = [];
  let cursor = bestKey;
  pathStates.push(states.get(cursor)!);
  while (previous.has(cursor)) {
    const prev = previous.get(cursor)!;
    pathEdges.push(prev.edge);
    cursor = prev.key;
    pathStates.push(states.get(cursor)!);
  }
  pathStates.reverse(); pathEdges.reverse();
  const pathNodes = pathStates.map(state => network.nodes.get(state.nodeId)!).filter(Boolean);
  if (!pathNodes.length) throw new Error("مسیر حمل‌ونقل عمومی ناقص است.");

  const first = pathNodes[0], last = pathNodes[pathNodes.length - 1];
  const startWalk = distanceBetween(origin, first), endWalk = distanceBetween(last, destination);
  const coordinates: [number, number][] = [[origin.lon, origin.lat], ...pathNodes.map(node => [node.lon, node.lat] as [number, number]), [destination.lon, destination.lat]];
  const distanceMeters = pathEdges.reduce((sum, edge) => sum + edge.distance, startWalk + endWalk);
  const steps: string[] = [];
  const maneuvers: Array<{ lat: number; lon: number; instruction: string }> = [];
  if (startWalk > 20) steps.push("پیاده‌روی تا ایستگاه " + first.name);
  let index = 0;
  while (index < pathEdges.length) {
    const edge = pathEdges[index];
    if (edge.mode === "walk") {
      const from = pathNodes[index], to = pathNodes[index + 1];
      steps.push("پیاده‌روی و تعویض ایستگاه از " + from.name + " به " + to.name);
      maneuvers.push({ lat: from.lat, lon: from.lon, instruction: steps[steps.length - 1] });
      index++;
      continue;
    }
    const startIndex = index, mode = edge.mode, line = edge.line;
    while (index + 1 < pathEdges.length && pathEdges[index + 1].mode === mode && pathEdges[index + 1].line === line) index++;
    const from = pathNodes[startIndex], to = pathNodes[index + 1];
    const label = mode === "metro" ? "مترو" : "اتوبوس";
    const instruction = "سوار " + label + " خط " + line + " در " + from.name + " شو و در " + to.name + " پیاده شو";
    steps.push(instruction);
    maneuvers.push({ lat: from.lat, lon: from.lon, instruction });
    index++;
  }
  if (endWalk > 20) steps.push("از آخرین ایستگاه تا مقصد پیاده‌روی کن");
  if (!steps.length) steps.push("مقصد در نزدیکی یکی از ایستگاه‌های حمل‌ونقل عمومی قرار دارد.");
  const lineSummary = [...new Set(pathEdges.filter(edge => edge.mode !== "walk").map(edge => (edge.mode === "metro" ? "مترو " : "اتوبوس ") + edge.line))];
  return {
    coordinates,
    distance: distanceMeters / 1000,
    time: bestTotal,
    steps,
    maneuvers,
    transitSummary: lineSummary.join(" ← ") || "پیاده‌روی",
    stops: pathNodes.map((node,index)=>({id:node.id,name:node.name,lat:node.lat,lon:node.lon,mode:node.mode,line:pathEdges[Math.min(index,pathEdges.length-1)]?.line||node.lines[0]||""})),
  };
}
