/** Resolved at build time to one file in /landlords, so each Worker holds only its own data. */
declare module "landlord-config" {
  const config: import("./types.ts").LandlordConfig;
  export default config;
}
