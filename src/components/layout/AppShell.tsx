'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Banner } from '@/components/layout/Banner';
import { DemoGuideDrawer } from '@/components/layout/DemoGuideDrawer';
import { Sidebar } from '@/components/layout/Sidebar';
import { TopBar } from '@/components/layout/TopBar';
import { CommandCentreScreen } from '@/components/screens/CommandCentreScreen';
import { DataAuditScreen } from '@/components/screens/DataAuditScreen';
import { DecisionCentreScreen } from '@/components/screens/DecisionCentreScreen';
import { FutureEngineScreen } from '@/components/screens/FutureEngineScreen';
import { ShipmentTwinScreen } from '@/components/screens/ShipmentTwinScreen';
import { SocialImpactScreen } from '@/components/screens/SocialImpactScreen';
import { ScreenId } from '@/lib/types';
import { useChillGuardStore } from '@/store/useChillGuardStore';

const emptySubscribe = () => () => {};

export function AppShell({ initialScreen }: { initialScreen?: ScreenId }) {
  const activeScreen = useChillGuardStore((s) => s.activeScreen);
  const setActiveScreen = useChillGuardStore((s) => s.setActiveScreen);
  const refreshAllLiveData = useChillGuardStore((s) => s.refreshAllLiveData);

  const pathname = usePathname();
  const router = useRouter();
  const readyRouteRef = useRef<ScreenId | null>(null);
  const liveLoadedRef = useRef(false);

  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    useChillGuardStore.persist.rehydrate();
    if (initialScreen) {
      readyRouteRef.current = null;
      setActiveScreen(initialScreen);
    }
    if (!liveLoadedRef.current) {
      liveLoadedRef.current = true;
      void refreshAllLiveData();
    }
  }, [initialScreen, refreshAllLiveData, setActiveScreen]);

  // Only push URL after the store has settled on initialScreen and a user interaction changes activeScreen
  useEffect(() => {
    if (!initialScreen || pathname === '/') return;

    if (activeScreen === initialScreen) {
      readyRouteRef.current = initialScreen;
      return;
    }

    if (readyRouteRef.current === initialScreen) {
      readyRouteRef.current = null;
      router.push(`/${activeScreen}`);
    }
  }, [activeScreen, initialScreen, pathname, router]);

  const screenToRender: ScreenId =
    pathname === '/' ? activeScreen : (initialScreen ?? activeScreen);

  const renderScreen = () => {
    switch (screenToRender) {
      case 'command-centre':
        return <CommandCentreScreen />;
      case 'shipment-twin':
        return <ShipmentTwinScreen />;
      case 'future-engine':
        return <FutureEngineScreen />;
      case 'decision-centre':
        return <DecisionCentreScreen />;
      case 'social-impact':
        return <SocialImpactScreen />;
      case 'data-audit':
        return <DataAuditScreen />;
    }
  };

  return (
    <div className="cg-theme-transition flex min-h-screen flex-col bg-[var(--cg-bg)] text-[var(--cg-text)]">
      <Banner />
      <div className="flex flex-1 flex-col lg:flex-row">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main
            id="main-content"
            className="flex-1 overflow-y-auto p-4 sm:p-6"
          >
            {!hydrated ? (
              <div className="mx-auto max-w-7xl">{renderScreen()}</div>
            ) : (
              <motion.div
                key={screenToRender}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15, ease: [0.22, 1, 0.36, 1] }}
                className="mx-auto max-w-7xl"
              >
                {renderScreen()}
              </motion.div>
            )}
          </main>
        </div>
      </div>
      <DemoGuideDrawer />
    </div>
  );
}
