# KUBIK

KUBIK is a browser-based twisty-puzzle simulator and practice app built with React, TypeScript, Three.js, and Vite.

## Run locally

1. Install dependencies: `npm install`
2. Copy `.env.example` to `.env.local` and add the API keys for online AI features you intend to use.
3. Start the development server: `npm run dev`
4. Create a production build: `npm run build`

## Physical puzzle camera scan (offline)

The physical-puzzle Camera Scan is a local, on-device workflow. It does not send camera frames or uploaded photos to an AI service. The scan path is implemented in:

- `src/components/CameraModeModal.tsx` — camera permission, live video frames, photo upload, guided face capture, and local scan UI.
- `src/logic/cameraDetection.ts` — pixel sampling, RGB-to-HSV and RGB-to-CIELAB conversion, lighting compensation, sticker classification, and frame stabilization.
- `src/logic/cameraScanTour.ts` and `src/logic/cubeStateSolver.ts` — guided face order, turn checks, and scanned-face validation.

The scanner samples the sticker geometry locally in a browser canvas, uses robust median pixel samples, adaptive lighting compensation, HSV/Hue plus CIELAB color matching, then validates the complete face set before passing it to the local puzzle workflow. Camera access requires a supported browser, permission, and a secure context (HTTPS or localhost). The app must already be loaded; this does not make every online feature of KUBIK available offline.

## Online AI features

AI Coach, voice/prompt commands, and other provider-backed tools remain separate online features. Configure their server-side API secrets only when you need them. They are not part of the physical-puzzle camera scan.
