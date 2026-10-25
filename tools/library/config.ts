export const routes = {
  "island-line": { source: "Routes/Island Line - Sheung Wan to Quarry Bay/Railway", file: "Route/HK_MTR/Island Line_up.rw", title: "Island Line · Sheung Wan → Central → Admiralty", start: 445, last: 2270, end: 2350, stops: ["Sheung Wan", "Central", "Admiralty"] },
  "tsuen-wan": { source: "Routes/Tsuen Wan Line - Tsuen Wan bound/Railway", file: "route/twl(ymt-tsw).rw", title: "Tsuen Wan Line · Yau Ma Tei → Mong Kok → Prince Edward", start: 10, last: 1560, end: 1650, stops: ["Yau Ma Tei", "Mong Kok", "Prince Edward"] },
};
export const trains = {
  a246: { source: "Trains/Island Line A246", title: "MTR A246", cabKind: "source" as const },
  a279: { source: "Trains/Kwun Tong Line A279-A262", title: "MTR A279–A262 · generic cab", cabKind: "generic" as const },
};
export const selections = {
  "island-line-a246": { route: "island-line", train: "a246", prefix: "/content/island-line/" },
  "island-line-a279": { route: "island-line", train: "a279", prefix: "/content/library/island-line-a279/" },
  "tsuen-wan-a246": { route: "tsuen-wan", train: "a246", prefix: "/content/library/tsuen-wan-a246/" },
  "tsuen-wan-a279": { route: "tsuen-wan", train: "a279", prefix: "/content/library/tsuen-wan-a279/" },
} as const;
