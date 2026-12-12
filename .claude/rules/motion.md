---
paths:
  - "src/components/{three,motion}/**/*.{ts,tsx}"
  - "src/components/home/HomeHero.tsx"
  - "src/components/layout/{FlightMapStage,TakeoffStage,Preloader,SmoothScroll,InteractionLayer}.tsx"
  - "src/components/sections/PageHero.tsx"
---

- WebGL girişleri three/scenes.tsx üzerinden client-only ve dinamik kalsın. SceneCanvas görünürlük, DPR ve reduced-motion davranışını koru. useFrame içinde React state güncellemesi ve gereksiz tahsis yapma.
- Ana sahne HomeHero → SkyHero (Sky.tsx) → AvtJet, yüklenirken Airliner. Footer → TakeoffStage → Takeoff. Harita LocationMap → FlightMapStage → FlightMap. Önce ilgili dalı izle.
- Intro, anime.js ve Lenis işlemlerini efekt temizliğinde geri al. Observer, RAF ve dinleyicileri temizle. Geri navigasyonda tekrar başlatmayı, mobil taşmayı ve azaltılmış harekette görünürlüğü doğrula.
