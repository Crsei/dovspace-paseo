import { Button } from "@/components/ui/button";
import { useTranslation } from "react-i18next";
import { indexWork, type WorkFilter } from "./model";
import type { GroupableItem } from "../grouping";
import React, { memo, useCallback, useRef, useState, useMemo, type ReactNode } from "react";
import { ScrollView, View } from "react-native";
import { Wrench } from "lucide-react-native";
import { StyleSheet } from "react-native-unistyles";
import { useDisclosureHold } from "@/agent-stream/disclosure";
import { IndentRail } from "@/components/indent-rail";
import { ExpandableBadge } from "@/components/message";
import { useIsCompactFormFactor } from "@/constants/layout";
import { useOverviewSummaryLabel } from "./label";
import type { OverviewToolCallGroup } from "./model";
import { OverviewToolCallGroupSheet } from "./sheet";

interface OverviewGroupProps {
  group: OverviewToolCallGroup;
  expanded: boolean;
  isLastInSequence: boolean;
  onExpandedChange: (groupId: string, expanded: boolean) => void;
  renderCall: (call: GroupableItem, isLast: boolean) => ReactNode;
}

const TOOL_CALL_GROUP_MAX_HEIGHT = 400;

export const OverviewToolCallGroupView = memo(function OverviewToolCallGroupView({
  group,
  expanded,
  isLastInSequence,
  onExpandedChange,
  renderCall,
}: OverviewGroupProps) {
  const isCompact = useIsCompactFormFactor();
  const aggregateSummary = useOverviewSummaryLabel(group.summary);
  const hold = useDisclosureHold();
  const toggle = useCallback(() => {
    const apply = () => onExpandedChange(group.run.id, !expanded);
    // Compact opens a sheet; nothing in the timeline moves.
    if (isCompact) apply();
    else hold(apply);
  }, [expanded, group.run.id, hold, isCompact, onExpandedChange]);
  const close = useCallback(() => {
    onExpandedChange(group.run.id, false);
  }, [group.run.id, onExpandedChange]);
  const renderDetails = useCallback(
    () => (
      <WorkDetails key={group.run.id} group={group} renderCall={renderCall} compact={isCompact} />
    ),
    [group, renderCall, isCompact],
  );

  if (isCompact) {
    return (
      <>
        <ExpandableBadge
          testID="tool-call-group"
          label={aggregateSummary}
          icon={Wrench}
          isLoading={group.isLoading}
          isExpanded={false}
          isLastInSequence={isLastInSequence}
          onToggle={toggle}
        />
        <OverviewToolCallGroupSheet visible={expanded} summary={aggregateSummary} onClose={close}>
          {expanded ? renderDetails() : null}
        </OverviewToolCallGroupSheet>
      </>
    );
  }

  return (
    <ExpandableBadge
      testID="tool-call-group"
      label={aggregateSummary}
      icon={Wrench}
      isLoading={group.isLoading}
      isExpanded={expanded}
      isLastInSequence={isLastInSequence}
      onToggle={toggle}
      renderDetails={renderDetails}
      borderlessWhenExpanded
    />
  );
});

const activeFilter = { selected: true };
const inactiveFilter = { selected: false };

function WorkDetails({
  group,
  renderCall,
  compact,
}: Pick<OverviewGroupProps, "group" | "renderCall"> & { compact: boolean }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<WorkFilter>("all");
  const hold = useDisclosureHold();
  const { calls } = group.run;
  const index = useMemo(() => indexWork(calls), [calls]);
  const selected = index[filter].length ? filter : "all";
  const labels: Record<WorkFilter, string> = {
    all: t("shell.commandCenter.tabs.all"),
    files: t("settings.sections.files"),
    commands: t("settings.sections.terminal"),
    search: t("common.actions.search"),
    failed: t("paneFind.failed"),
  };
  const choose = useMemo(() => {
    const select = (key: WorkFilter) => () =>
      compact ? setFilter(key) : hold(() => setFilter(key));
    return {
      all: select("all"),
      files: select("files"),
      commands: select("commands"),
      search: select("search"),
      failed: select("failed"),
    };
  }, [compact, hold]);
  const subset = index[selected];
  const rows = subset.map((position, i) => renderCall(calls[position]!, i === subset.length - 1));
  return (
    <View>
      <View style={styles.filters}>
        {(["all", "files", "commands", "search", "failed"] as const).map((key) =>
          index[key].length > 0 ? (
            <Button
              key={key}
              testID={"work-filter-" + key}
              size={compact ? "md" : "sm"}
              variant={selected === key ? "secondary" : "ghost"}
              accessibilityState={key === selected ? activeFilter : inactiveFilter}
              onPress={choose[key]}
            >
              {labels[key] + " " + index[key].length}
            </Button>
          ) : null,
        )}
      </View>
      {compact ? (
        rows
      ) : (
        <InlineGroupDetails
          key={selected}
          latestCallId={calls[subset[subset.length - 1]!]!.id}
          follow={selected === "all"}
        >
          {rows}
        </InlineGroupDetails>
      )}
    </View>
  );
}

function InlineGroupDetails({
  latestCallId,
  follow,
  children,
}: {
  latestCallId: string;
  follow: boolean;
  children: ReactNode;
}) {
  const scrollRef = useRef<ScrollView>(null);
  const lastRevealedCall = useRef<string | null>(null);
  const revealLatestCall = useCallback(() => {
    // A disclosure changes height without appending a call. Keep the reader's place then.
    if (!follow || lastRevealedCall.current === latestCallId) return;
    lastRevealedCall.current = latestCallId;
    scrollRef.current?.scrollToEnd({ animated: false });
  }, [follow, latestCallId]);
  return (
    <ScrollView
      ref={scrollRef}
      style={styles.scroll}
      contentContainerStyle={styles.content}
      nestedScrollEnabled
      showsVerticalScrollIndicator
      onContentSizeChange={revealLatestCall}
    >
      <IndentRail>{children}</IndentRail>
    </ScrollView>
  );
}

const styles = StyleSheet.create((theme) => ({
  filters: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: theme.spacing[1],
    alignItems: "center",
    paddingVertical: theme.spacing[1],
  },
  scroll: {
    maxHeight: TOOL_CALL_GROUP_MAX_HEIGHT,
  },
  content: {
    paddingTop: theme.spacing[1],
    paddingHorizontal: 13,
  },
}));
