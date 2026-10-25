export const routes = {
    "nyc-f": { shortenedForTesting: true, source: "Routes/NYC Subway F Line - v5.0 RC", file: "Route/NYCT-F [v5.0]/SMEE/F [CI To 179 - Culver LCL - 6 Av LCL - Queens EXP].csv", title: "NYC Subway F · Coney Island → Neptune Avenue", start: 1145, last: 2349, end: 2625, stops: ["Stillwell Avenue–Coney Island", "West 8th Street–New York Aquarium", "Neptune Avenue"], format: "csv" as const },
    "island-line": { shortenedForTesting: true, source: "Routes/Island Line - Sheung Wan to Quarry Bay/Railway", file: "Route/HK_MTR/Island Line_up.rw", title: "Island Line · Sheung Wan → Central → Admiralty", start: 445, last: 2270, end: 2350, stops: ["Sheung Wan", "Central", "Admiralty"] },
    "tsuen-wan": { shortenedForTesting: true, source: "Routes/Tsuen Wan Line - Tsuen Wan bound/Railway", file: "route/twl(ymt-tsw).rw", title: "Tsuen Wan Line · Yau Ma Tei → Mong Kok → Prince Edward", start: 10, last: 1560, end: 1650, stops: ["Yau Ma Tei", "Mong Kok", "Prince Edward"] },
};
export const trains = {
    r46: { source: "Trains/R46 2014 (8 Car)", title: "NYCT R46 · source cab", cabKind: "source" as const, format: "panel2" as const },
    a246: { source: "Trains/Island Line A246", title: "MTR A246", cabKind: "source" as const },
    a279: { source: "Trains/Kwun Tong Line A279-A262", title: "MTR A279–A262 · generic cab", cabKind: "generic" as const },
};
export const selections = {
    "nyc-f-r46": { route: "nyc-f", train: "r46", prefix: "/content/library/nyc-f-r46/" },
    "island-line-a246": { route: "island-line", train: "a246", prefix: "/content/island-line/" },
    "island-line-a279": { route: "island-line", train: "a279", prefix: "/content/library/island-line-a279/" },
    "tsuen-wan-a246": { route: "tsuen-wan", train: "a246", prefix: "/content/library/tsuen-wan-a246/" },
    "tsuen-wan-a279": { route: "tsuen-wan", train: "a279", prefix: "/content/library/tsuen-wan-a279/" },
} as const;
