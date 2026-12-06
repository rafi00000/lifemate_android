import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Skeleton } from '@/components/feedback/skeleton';
import { EmptyState, ErrorState } from '@/components/feedback/states';
import { PageTitle } from '@/components/layout/headers';
import { Screen } from '@/components/layout/screen';
import { Card } from '@/components/ui/card';
import { Fab } from '@/components/ui/fab';
import { Icon } from '@/components/ui/icon';
import { IconBadge } from '@/components/ui/misc';
import { ProgressBar } from '@/components/ui/progress';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { Text } from '@/components/ui/text';
import { TextField } from '@/components/ui/text-field';
import { useGroceryLists } from '@/features/groceries/api';
import { NewListSheet } from '@/features/groceries/new-list-sheet';
import { useNotes } from '@/features/notes/api';
import { useI18n } from '@/i18n';
import { errorMessage } from '@/services/api/errors';
import { enterCard, makeStyles, useTheme } from '@/theme';
import type { GroceryListSummary, Note } from '@/types/api';

type Tab = 'groceries' | 'notes';

export default function ListsScreen() {
  const styles = useStyles();
  const { tr } = useI18n();
  const [tab, setTab] = useState<Tab>('groceries');
  const [creating, setCreating] = useState(false);
  const [noteQuery, setNoteQuery] = useState('');
  const lists = useGroceryLists();
  const notes = useNotes(noteQuery);

  return (
    <>
      <Screen withTabBar withFab onRefresh={() => Promise.all([lists.refetch(), notes.refetch()])}>
        <PageTitle title={tr('listsTitle')} subtitle={tr('listsSubtitle')} />
        <SegmentedControl<Tab>
          value={tab}
          onChange={setTab}
          accessibilityLabel="Lists section"
          options={[
            { value: 'groceries', label: tr('segGroceries'), count: lists.data?.reduce((n, l) => n + l.pendingItems, 0) },
            { value: 'notes', label: tr('segNotes'), count: notes.data?.length },
          ]}
        />
        {tab === 'notes' ? (
          <View style={styles.search}>
            <TextField
              value={noteQuery}
              onChangeText={setNoteQuery}
              placeholder={tr('searchNotesPlaceholder')}
              icon="search"
              clearable
              returnKeyType="search"
              accessibilityLabel="Search notes"
            />
          </View>
        ) : null}
        <View style={styles.content}>
          {tab === 'groceries' ? (
            <GroceryLists query={lists} onCreate={() => setCreating(true)} />
          ) : (
            <Notes query={notes} searching={noteQuery.trim().length > 0} />
          )}
        </View>
      </Screen>
      <Fab
        aboveTabBar
        label={tab === 'groceries' ? 'New list' : 'New note'}
        onPress={() => (tab === 'groceries' ? setCreating(true) : router.push('/note-editor'))}
        testID="lists-fab"
      />
      <NewListSheet visible={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function GroceryLists({ query, onCreate }: { query: ReturnType<typeof useGroceryLists>; onCreate: () => void }) {
  const styles = useStyles();
  if (query.isPending) return <ListSkeleton />;
  if (query.isError && !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  if (!query.data || query.data.length === 0) {
    return (
      <EmptyState
        icon="shopping-cart"
        title="No grocery lists yet"
        message="Make a list for the weekly bazar and tick items off as you shop. Share checklists anytime via WhatsApp or SMS."
        actionLabel="Create a list"
        onAction={onCreate}
      />
    );
  }
  return (
    <View style={styles.stack}>
      {query.data.map((list, i) => (
        <Animated.View key={list.id} entering={enterCard(i)}>
          <ListCard list={list} />
        </Animated.View>
      ))}
    </View>
  );
}

function ListCard({ list }: { list: GroceryListSummary }) {
  const t = useTheme();
  const styles = useStyles();
  const bought = list.totalItems - list.pendingItems;

  return (
    <Card
      onPress={() => router.push({ pathname: '/grocery/[id]', params: { id: list.id } })}
      accessibilityLabel={`${list.name}, ${list.pendingItems} of ${list.totalItems} items left`}
      testID={`grocery-list-${list.id}`}>
      <View style={styles.listTop}>
        <IconBadge icon="shopping-bag" />
        <View style={styles.flex}>
          <Text variant="cardTitle" numberOfLines={1}>
            {list.name}
          </Text>
          <Text variant="caption" tone="textSecondary">
            {list.totalItems === 0
              ? 'Empty list'
              : list.pendingItems === 0
                ? 'Everything bought'
                : `${list.pendingItems} to buy · ${bought} in cart`}
          </Text>
        </View>
        <Icon name="chevron-right" size={18} tone="textTertiary" />
      </View>
      {list.totalItems > 0 ? (
        <ProgressBar
          value={bought / list.totalItems}
          height={6}
          color={list.pendingItems === 0 ? t.colors.success : t.colors.primary}
          style={styles.listProgress}
        />
      ) : null}
    </Card>
  );
}

function Notes({ query, searching }: { query: ReturnType<typeof useNotes>; searching: boolean }) {
  const styles = useStyles();
  if (query.isPending) return <ListSkeleton />;
  if (query.isError && !query.data) return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  if (!query.data || query.data.length === 0) {
    return (
      <EmptyState
        icon={searching ? 'search' : 'edit-3'}
        title={searching ? 'No matching notes' : 'No notes yet'}
        message={searching ? 'Try a different keyword.' : 'Jot down ideas, plans or quick checklists.'}
        actionLabel={searching ? undefined : 'Write a note'}
        onAction={searching ? undefined : () => router.push('/note-editor')}
      />
    );
  }
  return (
    <View style={styles.stack}>
      {query.data.map((note, i) => (
        <Animated.View key={note.id} entering={enterCard(i)}>
          <NoteCard note={note} />
        </Animated.View>
      ))}
    </View>
  );
}

function NoteCard({ note }: { note: Note }) {
  const styles = useStyles();
  const done = note.checklist.filter((c) => c.done).length;
  const lines = note.body.split('\n');
  const title = note.title || lines[0] || 'Checklist';
  const bodyPreview = note.title ? note.body : lines.slice(1).join('\n').trim();
  return (
    <Card onPress={() => router.push({ pathname: '/note-editor', params: { id: note.id } })} accessibilityLabel={`Note: ${title}`}>
      <View style={styles.noteTop}>
        <Text variant="cardTitle" numberOfLines={1} style={styles.flex}>
          {title}
        </Text>
        {note.pinned ? <Icon name="bookmark" size={16} tone="accentText" /> : null}
      </View>
      {bodyPreview ? (
        <Text variant="callout" tone="textSecondary" numberOfLines={2} style={styles.noteBody}>
          {bodyPreview}
        </Text>
      ) : null}
      {note.checklist.length > 0 ? (
        <View style={styles.noteChecklist}>
          {note.checklist.slice(0, 3).map((c, i) => (
            <View key={c.id ?? i} style={styles.checkLine}>
              <Icon name={c.done ? 'check-square' : 'square'} size={14} tone={c.done ? 'success' : 'textTertiary'} />
              <Text variant="caption" tone={c.done ? 'textTertiary' : 'textSecondary'} numberOfLines={1} style={c.done && styles.strike}>
                {c.text}
              </Text>
            </View>
          ))}
          <Text variant="label" tone="textSecondary">
            {done}/{note.checklist.length} done
          </Text>
        </View>
      ) : null}
    </Card>
  );
}

function ListSkeleton() {
  const styles = useStyles();
  return (
    <View style={styles.stack} accessibilityRole="progressbar" accessibilityLabel="Loading lists">
      <Skeleton height={92} radius={20} />
      <Skeleton height={92} radius={20} />
    </View>
  );
}

const useStyles = makeStyles((t) => ({
  flex: { flex: 1 },
  search: { marginTop: t.space.lg },
  content: { marginTop: t.space.xl },
  stack: { gap: t.space.md },
  listTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.md },
  listProgress: { marginTop: t.space.lg },
  noteTop: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  noteBody: { marginTop: t.space.xs },
  noteChecklist: { marginTop: t.space.md, gap: t.space.xs + 2 },
  checkLine: { flexDirection: 'row', alignItems: 'center', gap: t.space.sm },
  strike: { textDecorationLine: 'line-through' },
}));
