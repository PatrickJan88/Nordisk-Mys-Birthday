/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { createNordicCakeScene } from './scene/createScene';
import { ControlDock } from './components/ControlDock';
import { FoilCardOverlay } from './components/FoilCardOverlay';
import { BuilderInfoPopover } from './components/BuilderInfoPopover';
import {
  type CakeDesignId,
  type CameraPreset,
  type CandleCount,
  type SceneController,
  type SceneSnapshot,
} from './scene/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<SceneController | null>(null);

  const [snapshot, setSnapshot] = useState<SceneSnapshot>({
    litCount: 0,
    totalCandles: 7,
    hasLitAny: false,
    matchLit: false,
    wishRevealed: false,
    hurraBeat: 0,
    webglError: null,
  });

  const [cakeDesign, setCakeDesign] = useState<CakeDesignId>('bear');
  const [candleCount, setCandleCount] = useState<CandleCount>(7);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('table');
  const [muted, setMuted] = useState(false);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [savedWish, setSavedWish] = useState('');
  const [cardVisible, setCardVisible] = useState(false);
  const [builderOpen, setBuilderOpen] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const controller = createNordicCakeScene(container, {
      onStateChange: (next) => setSnapshot(next),
      onWishTriggered: () => {
        setBuilderOpen(false);
        setCardVisible(true);
      },
    });
    controllerRef.current = controller;

    return () => {
      controller.dispose();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleDesignChange = (design: CakeDesignId) => {
    setCakeDesign(design);
    controllerRef.current?.setCakeDesign(design);
  };

  const handleCandleCountChange = (count: CandleCount) => {
    setCandleCount(count);
    controllerRef.current?.setCandleCount(count);
  };

  const handleCameraChange = (preset: CameraPreset) => {
    setCameraPreset(preset);
    controllerRef.current?.setCameraPreset(preset);
  };

  const handleToggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      controllerRef.current?.setMuted(next);
      return next;
    });
  };

  const handleCloseCard = () => {
    setCardVisible(false);
    controllerRef.current?.resetWish();
  };

  const handleRelight = () => {
    setCardVisible(false);
    controllerRef.current?.resetWish();
    controllerRef.current?.lightAll();
  };

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0b1322]">
      {/* Dedicated isolated WebGL canvas mount */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {snapshot.webglError && (
        <div className="hud-panel fixed top-1/2 left-1/2 z-40 -translate-x-1/2 -translate-y-1/2 rounded-2xl px-6 py-4 text-center text-sm text-[#fff5e1]">
          {snapshot.webglError}
        </div>
      )}

      <AnimatePresence>
        {snapshot.hurraBeat > 0 && !cardVisible && (
          <motion.div
            key={snapshot.hurraBeat}
            initial={{ opacity: 0, y: -12, scale: 0.86 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="pointer-events-none fixed top-7 left-1/2 z-30 -translate-x-1/2"
          >
            <div className="rounded-full border border-[#f5d27a]/60 bg-[#2b1014]/92 px-7 py-2.5 shadow-[0_10px_30px_rgba(0,0,0,0.45)]">
              <span className="font-serif text-2xl font-bold tracking-wide text-[#ffe6a3] sm:text-3xl">
                {Array.from({ length: snapshot.hurraBeat }, () => 'Hurra!').join(' ')}
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <FoilCardOverlay
        visible={cardVisible}
        initialMessage={savedWish}
        onUpdateMessage={setSavedWish}
        onClose={handleCloseCard}
        onRelight={handleRelight}
      />

      <BuilderInfoPopover
        visible={builderOpen && !cardVisible}
        onClose={() => setBuilderOpen(false)}
      />

      {!cardVisible && (
        <ControlDock
          litCount={snapshot.litCount}
          totalCandles={candleCount}
          matchLit={snapshot.matchLit}
          cakeDesign={cakeDesign}
          cameraPreset={cameraPreset}
          muted={muted}
          builderOpen={builderOpen}
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((p) => !p)}
          onToggleMatch={() => controllerRef.current?.toggleMatch()}
          onLightAll={() => controllerRef.current?.lightAll()}
          onBlowOutAll={() => controllerRef.current?.blowOutAll()}
          onChangeDesign={handleDesignChange}
          onChangeCandleCount={handleCandleCountChange}
          onChangeCamera={handleCameraChange}
          onToggleMute={handleToggleMute}
          onToggleBuilder={() => setBuilderOpen((p) => !p)}
        />
      )}
    </main>
  );
}
