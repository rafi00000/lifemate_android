import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { TabBar } from '@/components/layout/tab-bar';
import { SpotlightTour } from '@/features/onboarding/spotlight-tour';
import { useI18n } from '@/i18n';
import { useTheme } from '@/theme';

export default function TabsLayout() {
  const t = useTheme();
  const { tr } = useI18n();
  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <TabBar {...props} />}
        screenOptions={{
          headerShown: false,
          sceneStyle: { backgroundColor: t.colors.background },
          animation: 'fade',
        }}>
        <Tabs.Screen name="index" options={{ title: tr('tabToday') }} />
        <Tabs.Screen name="tasks" options={{ title: tr('tabTasks') }} />
        <Tabs.Screen name="money" options={{ title: tr('tabMoney') }} />
        <Tabs.Screen name="bills" options={{ title: tr('tabBills') }} />
        <Tabs.Screen name="lists" options={{ title: tr('tabLists') }} />
      </Tabs>
      <SpotlightTour />
    </View>
  );
}
