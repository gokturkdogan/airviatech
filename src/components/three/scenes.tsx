"use client";

/**
 * WebGL scenes are client-only and code-split so the three.js bundle never
 * blocks first paint. Import scenes from here, not from their files.
 */
import dynamic from "next/dynamic";

export const SkyHero = dynamic(() => import("./Sky").then((m) => m.SkyHero), { ssr: false });
export const SkyBackdrop = dynamic(() => import("./Sky").then((m) => m.SkyBackdrop), { ssr: false });
export const FlightMap = dynamic(() => import("./FlightMap"), { ssr: false });
export const Takeoff = dynamic(() => import("./Takeoff"), { ssr: false });
export const CareerClimb = dynamic(() => import("./Career").then((m) => m.CareerClimb), { ssr: false });
export const CareerNetwork = dynamic(() => import("./Career").then((m) => m.CareerNetwork), { ssr: false });
export const CareerArrival = dynamic(() => import("./Career").then((m) => m.CareerArrival), { ssr: false });
export const FeaturesRadar = dynamic(() => import("./Features").then((m) => m.FeaturesRadar), { ssr: false });
export const FeaturesMorph = dynamic(() => import("./Morph"), { ssr: false });
export const FeaturesCabin = dynamic(() => import("./Cabin"), { ssr: false });
export const FeaturesHub = dynamic(() => import("./Features").then((m) => m.FeaturesHub), { ssr: false });
export const InfraCity = dynamic(() => import("./Infra").then((m) => m.InfraCity), { ssr: false });
export const InfraStream = dynamic(() => import("./Infra").then((m) => m.InfraStream), { ssr: false });
export const SuppliersOrbit = dynamic(() => import("./Suppliers").then((m) => m.SuppliersOrbit), { ssr: false });
export const SupplierSystems = dynamic(() => import("./SupplierSystems").then((m) => m.SupplierSystems), { ssr: false });
export const InfraCentre = dynamic(() => import("./Infra").then((m) => m.InfraCentre), { ssr: false });
export const ProductScene = dynamic(() => import("./Products").then((m) => m.ProductScene), { ssr: false });
