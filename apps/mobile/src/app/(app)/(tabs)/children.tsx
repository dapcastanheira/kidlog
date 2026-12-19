import { router } from 'expo-router';
import { Baby, ChevronRight } from 'lucide-react-native';
import { RefreshControl, View } from 'react-native';
import { Avatar, Button, Card, EmptyState, ErrorState, LoadingState, Row, Screen, Stack, Text } from '@/components/ui';
import { ageLabel, useChildren, usePhotoUrl } from '@/features/children/hooks';
import type { Child } from '@/features/children/api';
import { isParentRole, useFamily } from '@/features/family/hooks';
import { colors, spacing } from '@/theme/tokens';

export default function ChildrenScreen() {
  const { family, member } = useFamily();
  const children = useChildren(family.id);
  const canEdit = isParentRole(member.role);

  return (
    <Screen refreshControl={<RefreshControl refreshing={children.isRefetching} onRefresh={() => void children.refetch()} />}>
      <Row justify="space-between">
        <Text variant="title">Children</Text>
        {canEdit && (children.data?.length ?? 0) > 0 ? <Button label="Add child" tone="secondary" onPress={() => router.push('/child/new')} /> : null}
      </Row>
      {children.isLoading ? (
        <LoadingState />
      ) : children.error && !children.data ? (
        <ErrorState error={children.error} onRetry={() => children.refetch()} />
      ) : (children.data ?? []).length === 0 ? (
        <Card>
          <EmptyState
            icon={<Baby size={26} color={colors.sageDeep} />}
            title="Add your first child"
            message="Each child gets a profile with appointments, vaccinations, activities and milestones."
            action={canEdit ? { label: 'Add a child', onPress: () => router.push('/child/new') } : undefined}
          />
        </Card>
      ) : (
        <Stack gap={spacing.md}>
          {(children.data ?? []).map((c) => (
            <ChildCard key={c.id} child={c} />
          ))}
        </Stack>
      )}
    </Screen>
  );
}

function ChildCard({ child }: { child: Child }) {
  const photo = usePhotoUrl(child.photo_path);
  const age = ageLabel(child.date_of_birth);
  return (
    <Card onPress={() => router.push({ pathname: '/child/[id]', params: { id: child.id } })} accessibilityLabel={`${child.first_name}, open profile`}>
      <Row gap={spacing.lg}>
        <Avatar name={child.first_name} color={child.color} uri={photo.data} size={64} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="heading">{child.first_name}</Text>
          {age ? (
            <Text color={colors.textMuted}>{age}</Text>
          ) : (
            <Text color={colors.textFaint}>Add a date of birth</Text>
          )}
        </View>
        <ChevronRight size={20} color={colors.textMuted} />
      </Row>
    </Card>
  );
}
