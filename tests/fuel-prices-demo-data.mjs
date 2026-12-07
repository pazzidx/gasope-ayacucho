// Exclusivo de la demostración local. Establecimientos y precios ficticios.
const stations = [
  ["01", "Amanecer", "Ayacucho", -13.154, -74.225, [
    ["REGULAR", 14.50, true], ["PREMIUM", 16.30, true], ["DIESEL", 15.35, false],
  ]],
  ["02", "Horizonte", "Ayacucho", -13.161, -74.224, [
    ["REGULAR", 15.40, true], ["GLP", 7.20, true],
  ]],
  ["03", "Colibrí", "Carmen Alto", -13.177, -74.237, [
    ["REGULAR", 14.10, false], ["DIESEL", 14.80, true], ["GLP", 7.60, true],
  ]],
  ["04", "Estrella", "San Juan Bautista", -13.173, -74.218, [
    ["REGULAR", 14.90, true], ["PREMIUM", 16.75, false], ["GNV", 4.85, true],
  ]],
  ["05", "Mirador", "Jesús Nazareno", -13.143, -74.220, [
    ["REGULAR", 15.15, true], ["DIESEL", 14.65, true], ["GLP", 7.55, false],
  ]],
  ["06", "Quinua", "Andrés Avelino Cáceres Dorregaray", -13.165, -74.209, [
    ["REGULAR", 13.90, true], ["PREMIUM", 16.10, true], ["GNV", 4.70, false],
  ]],
];

export const demoStations = stations.map(([id, name, district, latitude, longitude, offers]) => ({
  id: `13000000-0000-4000-8000-0000000000${id}`,
  name: `DEMO · ${name}`,
  district,
  latitude,
  longitude,
  offers,
}));
