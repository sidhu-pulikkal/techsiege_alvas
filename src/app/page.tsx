'use client';

import { useEffect, useSyncExternalStore } from 'react';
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
    <div className="flex min-h-screen flex-col bg-[#F5F7F7] text-[#1B2326]">
      <Banner />
      <div className="flex flex-1 flex-col lg:flex-row">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar />
          <main
            id="main-content"
            data-hydrated={hydrated ? 'true' : 'false'}
            className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 lg:px-8"
          >
            <div className="mx-auto max-w-[1360px]">{renderScreen()}</div>
          </main>
        </div>
      </div>
      <DemoGuideDrawer />
    </div>
  );
}
