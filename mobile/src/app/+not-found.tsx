import { router } from 'expo-router';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { EmptyState } from '@/components/feedback/states';
import { makeStyles } from '@/theme';

export default function NotFoundScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <EmptyState
        icon="compass"
        title="Screen not found"
        message="That link doesn’t match a screen in LifeMate."
        actionLabel="Go to Today"
        onAction={() => router.replace('/')}
      />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  root: { flex: 1, backgroundColor: t.colors.background, justifyContent: 'center', padding: t.gutter },
}));
