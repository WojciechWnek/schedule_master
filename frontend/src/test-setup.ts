export function setup() {
  process.env.TZ = "Europe/Warsaw"; // UTC+1 in winter, UTC+2 in summer (DST starts Sun 2030-03-31)
}
