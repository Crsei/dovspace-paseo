import { memo, useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Text, View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import type { AssistantPresentationProps } from "@/agent-stream/assistant-presentation";
import { PlanCard } from "@/components/plan-card";
import { presentProductReply } from "./product-reply";

export const ProductReplyMessage = memo(
  function ProductReplyMessage({ text, phase }: AssistantPresentationProps) {
    const { i18n } = useTranslation();
    const en = i18n.language === "en";
    const reply = useMemo(
      () => (phase === "complete" ? presentProductReply(text) : null),
      [phase, text],
    );
    if (!reply)
      return (
        <Text style={styles.hint}>
          {en ? "Putting the options together…" : "正在整理想法和取舍…"}
        </Text>
      );
    if (reply.kind === "unreadable")
      return (
        <Text style={styles.hint}>
          {en
            ? "I couldn't read a complete proposal. Ask for a revised answer or continue with your idea."
            : "没有收到完整方案。可以请伙伴重新整理，也可以继续描述你的想法。"}
        </Text>
      );
    if (reply.kind === "text")
      return (
        <Text selectable style={styles.copy}>
          {reply.text}
        </Text>
      );
    return (
      <View style={styles.message}>
        <Text selectable style={styles.title}>
          {reply.title}
        </Text>
        {reply.questions.length > 0 ? (
          <>
            {reply.questions.map((question) => (
              <Text selectable key={question} style={styles.copy}>
                {question}
              </Text>
            ))}
            <Text style={styles.hint}>
              {en
                ? "Reply below with your preference or explain what you want to keep."
                : "在下方直接回答，或说说你希望保留什么。"}
            </Text>
          </>
        ) : (
          <>
            <Text selectable style={styles.copy}>
              {reply.reason}
            </Text>
            {reply.plans.map((plan) => (
              <PlanCard
                key={plan.name}
                title={plan.name}
                description={plan.summary}
                text={`**${en ? "Trade-off" : "取舍"}**  ${plan.risks}\n\n**${en ? "Try it" : "怎么验证"}**  ${plan.acceptance}`}
              />
            ))}
            <Text style={styles.hint}>
              {en
                ? "You can refine these options in chat. Review the proposal before sharing it."
                : "可以继续聊，也可以在下方查看候选方案。核对后再决定是否分享。"}
            </Text>
          </>
        )}
      </View>
    );
  },
  (prev, next) =>
    prev.phase === next.phase && (prev.phase === "streaming" || prev.text === next.text),
);

const styles = StyleSheet.create((theme) => ({
  message: { paddingVertical: theme.spacing[3], gap: theme.spacing[2] },
  title: {
    color: theme.colors.foreground,
    fontSize: theme.fontSize.base,
    fontWeight: theme.fontWeight.semibold,
    lineHeight: 23,
  },
  copy: { color: theme.colors.foreground, fontSize: theme.fontSize.base, lineHeight: 23 },
  hint: {
    color: theme.colors.foregroundMuted,
    fontSize: theme.fontSize.sm,
    lineHeight: 21,
    paddingVertical: theme.spacing[2],
  },
}));
