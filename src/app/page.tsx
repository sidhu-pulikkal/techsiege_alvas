'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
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
import { useChillGuardStore } from '@/store/useChillGuardStore';

const emptySubscribe = () => () => {};

export default function HomePage() {
  const activeScreen = useChillGuardStore((s) => s.activeScreen);
  const refreshAllLiveData = useChillGuardStore((s) => s.refreshAllLiveData);
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  useEffect(() => {
    useChillGuardStore.persist.rehydrate();
    void refreshAllLiveData();
  }, [refreshAllLiveData]);

  const renderScreen = () => {
    switch (activeScreen) {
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
    <div className="flex min-h-screen flex-col bg-[#080D18] text-[#E6EEF8]">
      <Banner />
      <div className="flex flex-1 flex-col lg:flex-row">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main className="flex-1 overflow-y-auto p-4 sm:p-6">
            {!hydrated ? (
              <div className="mx-auto max-w-7xl">{renderScreen()}</div>
            ) : (
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeScreen}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.16, ease: 'easeOut' }}
                  className="mx-auto max-w-7xl"
                >
                  {renderScreen()}
                </motion.div>
              </AnimatePresence>
            )}
          </main>
        </div>
      </div>
      <DemoGuideDrawer />
    </div>
  );
}
